"""Audit hardening: outcome/request id/before-after fields and append-only guards.

Revision ID: 006_audit_hardening
Revises: 005_stock_movements
Create Date: 2026-11-14
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "006_audit_hardening"
down_revision: Union[str, None] = "005_stock_movements"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


APPEND_ONLY_TABLES = ("audit_logs", "stock_movements")


def upgrade() -> None:
    # Company-wide events (ADMIN login, branch administration) have no single
    # branch, so the audit trail must allow a NULL branch_id. Existing scoped
    # rows keep their branch; nothing is rewritten.
    op.alter_column("audit_logs", "branch_id", existing_type=sa.Integer(), nullable=True)

    op.add_column(
        "audit_logs",
        sa.Column("result", sa.String(length=20), nullable=False, server_default="success"),
    )
    op.add_column("audit_logs", sa.Column("request_id", sa.String(length=64), nullable=True))
    op.add_column("audit_logs", sa.Column("previous_value", sa.Text(), nullable=True))
    op.add_column("audit_logs", sa.Column("new_value", sa.Text(), nullable=True))

    op.create_index("ix_audit_logs_result", "audit_logs", ["result"])
    op.create_index("ix_audit_logs_request_id", "audit_logs", ["request_id"])
    op.create_index(
        "ix_audit_logs_branch_timestamp", "audit_logs", ["branch_id", "timestamp"]
    )
    op.create_index("ix_audit_logs_action_timestamp", "audit_logs", ["action", "timestamp"])

    # Append-only enforcement at the database level. Triggers protect the audit
    # trail (and the stock ledger) even for the application's own database role,
    # which owns these tables and could otherwise UPDATE/DELETE them.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION reject_append_only_mutation() RETURNS trigger AS $$
        BEGIN
            RAISE EXCEPTION '% is append-only; % is not permitted', TG_TABLE_NAME, TG_OP
                USING ERRCODE = 'restrict_violation';
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    for table in APPEND_ONLY_TABLES:
        op.execute(
            f"""
            CREATE TRIGGER trg_{table}_append_only
            BEFORE UPDATE OR DELETE ON {table}
            FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();
            """
        )

    # Keep DELETE/UPDATE privileges off the table for non-owner roles as a second
    # layer; the trigger above is what protects owner connections such as Neon's.
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'stefab_app') THEN
                EXECUTE 'REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs, stock_movements FROM stefab_app';
            END IF;
        END;
        $$;
        """
    )


def downgrade() -> None:
    for table in APPEND_ONLY_TABLES:
        op.execute(f"DROP TRIGGER IF EXISTS trg_{table}_append_only ON {table}")
    op.execute("DROP FUNCTION IF EXISTS reject_append_only_mutation()")

    op.drop_index("ix_audit_logs_action_timestamp", table_name="audit_logs")
    op.drop_index("ix_audit_logs_branch_timestamp", table_name="audit_logs")
    op.drop_index("ix_audit_logs_request_id", table_name="audit_logs")
    op.drop_index("ix_audit_logs_result", table_name="audit_logs")
    op.drop_column("audit_logs", "new_value")
    op.drop_column("audit_logs", "previous_value")
    op.drop_column("audit_logs", "request_id")
    op.drop_column("audit_logs", "result")
    op.alter_column("audit_logs", "branch_id", existing_type=sa.Integer(), nullable=False)
