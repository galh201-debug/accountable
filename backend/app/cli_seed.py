"""`npm run seed`: reset a database on this computer to the sample data."""

import sys

from . import db, migrate
from .seed import seed_database


def main() -> None:
    url = db.resolve_database()
    if not db.is_local(url):
        sys.exit(
            f"Not seeding: DATABASE_URL points at {url.host}, not at this computer. "
            "Seeding deletes every record, so it only runs on a local database."
        )
    engine = db.make_engine(url)
    migrate.upgrade(engine)
    seed_database(engine)
    print(f"Database reset to the sample data: {url.render_as_string(hide_password=True)}")


if __name__ == "__main__":
    main()
