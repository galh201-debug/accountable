"""`npm run seed`: reset the database to the sample data."""

from . import db
from .seed import seed_database


def main() -> None:
    path = db.resolve_db_path()
    engine = db.make_engine(path)
    db.create_tables(engine)
    seed_database(engine)
    print(f"Database reset to the sample data: {path}")


if __name__ == "__main__":
    main()
