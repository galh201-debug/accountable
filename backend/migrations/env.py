"""Alembic's entry point. The app passes in its own connection (backend/app/migrate.py).

With no connection, only an address, it prints the SQL instead of running it.
"""

from alembic import context

from backend.app import db

connection = context.config.attributes.get("connection")

if connection is None:
    context.configure(url=context.config.get_main_option("sqlalchemy.url"), target_metadata=db.metadata)
else:
    context.configure(connection=connection, target_metadata=db.metadata)

with context.begin_transaction():
    context.run_migrations()
