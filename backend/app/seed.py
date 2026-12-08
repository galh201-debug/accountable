"""Sample data. Fixed lists, dates relative to the day of seeding, no randomness (R-SEED-*)."""

import calendar
from datetime import date, datetime, time, timedelta

from sqlalchemy import delete, insert
from sqlalchemy.engine import Connection, Engine

from . import db, rules

# name, website, industry, notes
ORGANIZATIONS = [
    (
        "Northwind Logistics",
        "northwindlogistics.com",
        "Logistics",
        "Regional freight and warehousing. Long-time customer.",
    ),
    (
        "Brightwave Energy",
        "brightwaveenergy.com",
        "Energy",
        "Solar and battery installer. Decisions go through the CEO.",
    ),
    ("Harbor & Pine Foods", "harborpinefoods.com", "Food & Beverage", "Small producer growing into wholesale."),
    ("Lumen Health Partners", "lumenhealth.org", "Healthcare", "Group of six clinics. Slow but steady buyers."),
    ("Cobalt Software", "cobaltsoftware.io", "Software", "Product company. Technical buyers who want detail."),
    ("Ridgeline Construction", "ridgelineconstruction.com", "Construction", None),
    ("Verdant Retail Group", "verdantretail.com", "Retail", "Twelve stores and a growing online shop."),
    (
        "Atlas Financial Advisors",
        "atlasfinancial.com",
        "Financial Services",
        "Compliance review needed on every purchase.",
    ),
    ("Sparrow Education", "sparrowedu.org", "Education", "Private school group. Budgets are set in spring."),
    ("Meridian Manufacturing", "meridianmfg.com", "Manufacturing", "Two plants. Interested in automation."),
    ("Tidewater Hospitality", "tidewaterhospitality.com", "Hospitality", None),
    ("Quill Media", "quillmedia.co", "Media", "Digital publisher. Contracts renew each January."),
]

# name, job title, organization index, status
CONTACTS = [
    ("Maya Okafor", "Head of Operations", 0, "customer"),
    ("Daniel Reyes", "Procurement Lead", 0, "qualified"),
    ("Priya Nair", "Fleet Manager", 0, "lead"),
    ("Tom Eriksen", "CEO", 1, "customer"),
    ("Hannah Wolfe", "Project Director", 1, "qualified"),
    ("Luis Ferreira", "Finance Manager", 1, "lead"),
    ("Grace Liu", "Founder", 2, "customer"),
    ("Marcus Bell", "Purchasing Manager", 2, "qualified"),
    ("Isla Brennan", "Marketing Lead", 2, "lead"),
    ("Amir Haddad", "Medical Director", 3, "customer"),
    ("Sofia Marino", "Practice Manager", 3, "qualified"),
    ("Ben Carter", "IT Manager", 3, "lead"),
    ("Naomi Fischer", "CTO", 4, "customer"),
    ("Raj Patel", "VP Engineering", 4, "customer"),
    ("Elena Petrova", "Product Manager", 4, "qualified"),
    ("Chris Doyle", "Site Manager", 5, "qualified"),
    ("Aisha Khan", "Operations Director", 5, "customer"),
    ("Jonas Weber", "Estimator", 5, "lead"),
    ("Olivia Grant", "Buying Director", 6, "customer"),
    ("Felix Moreau", "Store Operations Manager", 6, "qualified"),
    ("Yuki Tanaka", "E-commerce Lead", 6, "lead"),
    ("Victor Alvarez", "Managing Partner", 7, "customer"),
    ("Charlotte Hughes", "Client Director", 7, "qualified"),
    ("Ethan Brooks", "Analyst", 7, "lead"),
    ("Lena Schmidt", "Head of School", 8, "qualified"),
    ("Omar Rahman", "Business Manager", 8, "customer"),
    ("Ruth Adler", "Plant Manager", 9, "customer"),
    ("Kevin Osei", "Supply Chain Manager", 9, "qualified"),
    ("Sara Lindqvist", "Engineering Lead", 9, "lead"),
    ("Paolo Conti", "General Manager", 10, "customer"),
    ("Mia Johansson", "Events Manager", 10, "qualified"),
    ("Noah Bennett", "Editor in Chief", 11, "qualified"),
    ("Zara Ahmed", "Commercial Director", 11, "lead"),
    ("Arthur Pell", "Independent consultant", None, "lead"),
]

# Won and Lost deals: name, organization, contact, stage, value in dollars, (months ago, day of month)
CLOSED_DEALS = [
    ("Fleet tracking rollout", 0, 0, "Won", 48000, (0, 1)),
    ("Solar array maintenance contract", 1, 3, "Won", 126000, (1, 12)),
    ("Wholesale supply agreement", 2, 6, "Won", 32500, (2, 8)),
    ("Clinic scheduling system", 3, 9, "Won", 54000, (2, 22)),
    ("Platform licence renewal", 4, 12, "Won", 87500, (3, 15)),
    ("Site safety audit", 5, 16, "Won", 18400, (4, 5)),
    ("Loyalty programme build", 6, 18, "Won", 41200, (5, 19)),
    ("Advisory retainer", 7, 21, "Won", 36000, (6, 10)),
    ("Curriculum software", 8, 25, "Won", 22800, (7, 27)),
    ("Line automation study", 9, 26, "Won", 69000, (9, 3)),
    ("Venue booking system", 10, 29, "Won", 27500, (10, 17)),
    ("Annual sponsorship package", 11, 31, "Won", 15000, (11, 20)),
    ("Cold chain monitoring", 2, 7, "Lost", 29000, (1, 25)),
    ("Telehealth pilot", 3, 10, "Lost", 44000, (3, 9)),
    ("Mobile app rebuild", 6, 19, "Lost", 61000, (5, 28)),
    ("Warehouse robotics", 0, 1, "Lost", 95000, (8, 14)),
]

# Open deals: name, organization, contact, stage, value in dollars, close date in days from today
# (negative means running late), probability set by hand (None keeps the stage's usual one)
OPEN_DEALS = [
    ("Route optimisation add-on", 0, 1, "Negotiation", 38000, 9, None),
    ("Battery storage install", 1, 4, "Negotiation", 152000, 21, None),
    ("Data platform migration", 4, 13, "Negotiation", 74000, -3, None),
    ("Equipment financing review", 7, 22, "Proposal", 28000, 34, None),
    ("Retail analytics dashboard", 6, 19, "Proposal", 46500, 48, 55),
    ("Patient intake redesign", 3, 10, "Proposal", 52000, -9, None),
    ("Plant maintenance contract", 9, 27, "Qualified", 83000, 62, None),
    ("Campus network upgrade", 8, 24, "Qualified", 31000, 40, None),
    ("Project management tooling", 5, 15, "Qualified", 24500, -18, None),
    ("Seasonal menu supply", 2, 8, "Qualified", 12800, 27, None),
    ("Hotel group workshop series", 10, 30, "New", 19500, 75, None),
    ("Content licensing deal", 11, 32, "New", 26000, 85, None),
    ("Warehouse sensors trial", 0, 2, "New", 14000, -26, None),
    ("Consulting engagement", None, 33, "New", 9000, 55, None),
]

ACTIVITY_COUNT = 42
# Which of the 42 activities carry a follow-up, and when (days from today)
OVERDUE_FOLLOW_UPS = {2: -2, 9: -4, 15: -7, 21: -11, 33: -15}
UPCOMING_FOLLOW_UPS = {4: 0, 6: 1, 11: 2, 17: 4, 24: 6, 28: 9, 36: 13}
DONE_FOLLOW_UPS = {1: -3, 7: -6, 13: -10, 19: -14, 26: -20}

DESCRIPTIONS = {
    "note": [
        "Went over the account with the team. {first} is the person to keep close.",
        "{first} prefers short updates by email and decisions made on Fridays.",
        "Budget for {topic} is approved. Waiting on the final sign-off.",
    ],
    "call": [
        "Called {first} to talk through {topic}. Open questions on timing.",
        "Quick call with {first}. They want a clearer price breakdown for {topic}.",
        "Check-in call with {first}. Happy with progress so far.",
    ],
    "email": [
        "Sent {first} the updated proposal for {topic}.",
        "Emailed {first} a summary of our last meeting about {topic}.",
        "{first} replied with questions about {topic}. Answered the same day.",
    ],
}
TYPES = ["note", "call", "email"]


def month_date(today: date, months_ago: int, day: int) -> date:
    """A date in the calendar month `months_ago` before today's, never later than today."""
    month_index = today.year * 12 + (today.month - 1) - months_ago
    year, month = divmod(month_index, 12)
    month += 1
    result = date(year, month, min(day, calendar.monthrange(year, month)[1]))
    return min(result, today)


def _stamp(day: date, hour: int) -> str:
    return datetime.combine(day, time(hour, 0)).isoformat()


def seed_connection(conn: Connection, today: date) -> None:
    """Replace everything in the database with the sample data."""
    for table in (db.activities, db.deals, db.contacts, db.organizations):
        conn.execute(delete(table))

    created = _stamp(today - timedelta(days=90), 9)

    org_ids = []
    for name, website, industry, notes in ORGANIZATIONS:
        org_ids.append(
            db.insert_row(
                conn,
                db.organizations,
                name=name,
                website=website,
                industry=industry,
                notes=notes,
                created_at=created,
                updated_at=created,
            )
        )

    contact_ids = []
    for index, (name, title, org, status) in enumerate(CONTACTS):
        first, last = name.lower().split(" ")[0], name.lower().split(" ")[-1]
        domain = ORGANIZATIONS[org][1] if org is not None else "example.com"
        contact_ids.append(
            db.insert_row(
                conn,
                db.contacts,
                name=name,
                email=f"{first}.{last}@{domain}",
                phone=f"+1 555 01{index:02d}",
                job_title=title,
                status=status,
                organization_id=org_ids[org] if org is not None else None,
                created_at=created,
                updated_at=created,
            )
        )

    deal_rows = []  # (id, name, contact index, stage, close date)
    position_in_stage: dict[str, int] = {}

    def add_deal(name, org, contact, stage, dollars, close, probability):
        position_in_stage[stage] = position_in_stage.get(stage, 0) + 1
        deal_id = db.insert_row(
            conn,
            db.deals,
            name=name,
            organization_id=org_ids[org] if org is not None else None,
            contact_id=contact_ids[contact] if contact is not None else None,
            stage=stage,
            value_cents=dollars * 100,
            probability=rules.default_probability(stage) if probability is None else probability,
            close_date=close.isoformat(),
            position=position_in_stage[stage] * rules.POSITION_STEP,
            created_at=created,
            updated_at=created,
        )
        deal_rows.append((deal_id, name, contact, stage, close))

    for name, org, contact, stage, dollars, (months_ago, day) in CLOSED_DEALS:
        add_deal(name, org, contact, stage, dollars, month_date(today, months_ago, day), None)
    for name, org, contact, stage, dollars, offset, probability in OPEN_DEALS:
        add_deal(name, org, contact, stage, dollars, today + timedelta(days=offset), probability)

    # Timeline entries for the first few closed deals, as if they had been dragged there.
    for deal_id, _name, contact, stage, close in [r for r in deal_rows if r[3] in ("Won", "Lost")][:4] + [
        r for r in deal_rows if r[3] == "Lost"
    ][1:3]:
        stamp = _stamp(close, 16)
        conn.execute(
            insert(db.activities).values(
                type="note",
                kind="stage_change",
                deal_id=deal_id,
                contact_id=contact_ids[contact] if contact is not None else None,
                description=rules.stage_change_text("Negotiation", stage),
                occurred_at=stamp,
                done=False,
                created_at=stamp,
                updated_at=stamp,
            )
        )

    for i in range(ACTIVITY_COUNT):
        kind = TYPES[i % 3]
        if i < 30:  # most activities hang off a deal, and its main contact
            deal_id, deal_name, contact, _stage, _close = deal_rows[(i * 7) % len(deal_rows)]
            if contact is None:
                contact = 33
            deal_ref = deal_id
        else:
            contact, deal_name, deal_ref = (i * 5) % len(CONTACTS), "their needs", None
        first = CONTACTS[contact][0].split(" ")[0]
        text = DESCRIPTIONS[kind][(i // 3) % 3].format(first=first, topic=deal_name.lower())
        happened = _stamp(today - timedelta(days=i + 1), 9 + i % 8)

        follow_up = None
        done = False
        if i in OVERDUE_FOLLOW_UPS:
            follow_up = today + timedelta(days=OVERDUE_FOLLOW_UPS[i])
        elif i in UPCOMING_FOLLOW_UPS:
            follow_up = today + timedelta(days=UPCOMING_FOLLOW_UPS[i])
        elif i in DONE_FOLLOW_UPS:
            follow_up, done = today + timedelta(days=DONE_FOLLOW_UPS[i]), True

        conn.execute(
            insert(db.activities).values(
                type=kind,
                kind="manual",
                contact_id=contact_ids[contact],
                deal_id=deal_ref,
                description=text,
                occurred_at=happened,
                follow_up_date=follow_up.isoformat() if follow_up else None,
                done=done,
                created_at=happened,
                updated_at=happened,
            )
        )


def seed_database(engine: Engine, today: date | None = None) -> None:
    """Reset the database to the sample data, in one transaction."""
    with engine.begin() as conn:
        seed_connection(conn, today or date.today())
