"""
Main FastAPI Application Entrypoint for Digital e-Vote Online Indian Voting System.
Developed by Abhinandan Kumar (BCA Final Year Student, 2024-2027, GL Bajaj Institute of Technology & Management).
"""

import os
import hashlib
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import engine, Base, SessionLocal
from .models import (
    ConstituencyModel,
    CandidateModel,
    VoterModel,
    CitizenGrievanceModel,
    AuditLogModel,
)
from .routes.voting import router as voting_router, GENESIS_ROOT
from .admin_panel import admin_router

# Initialize SQL Database tables automatically
Base.metadata.create_all(bind=engine)


def seed_default_data():
    """Populate default election records aligned with frontend IDs so SQL works out of the box."""
    db = SessionLocal()
    try:
        if db.query(ConstituencyModel).filter(ConstituencyModel.id == "pc_gautam_buddha_nagar").first() is None:
            featured = [
                ConstituencyModel(
                    id="pc_gautam_buddha_nagar",
                    code="PC-13",
                    name="Gautam Buddha Nagar",
                    name_hi="गौतम बुद्ध नगर",
                    state="Uttar Pradesh",
                    state_hi="उत्तर प्रदेश",
                    type="Lok Sabha",
                    total_electors=2675000,
                    total_votes_polled=1418200,
                    phase=2,
                ),
                ConstituencyModel(
                    id="pc_varanasi",
                    code="PC-77",
                    name="Varanasi",
                    name_hi="वाराणसी",
                    state="Uttar Pradesh",
                    state_hi="उत्तर प्रदेश",
                    type="Lok Sabha",
                    total_electors=1984250,
                    total_votes_polled=1245890,
                    phase=7,
                ),
                ConstituencyModel(
                    id="pc_new_delhi",
                    code="PC-04-DL",
                    name="New Delhi",
                    name_hi="नई दिल्ली",
                    state="NCT of Delhi",
                    state_hi="राष्ट्रीय राजधानी क्षेत्र दिल्ली",
                    type="Lok Sabha",
                    total_electors=1521400,
                    total_votes_polled=894320,
                    phase=6,
                ),
                ConstituencyModel(
                    id="pc_wayanad",
                    code="PC-04-KL",
                    name="Wayanad",
                    name_hi="वायनाड",
                    state="Kerala",
                    state_hi="केरल",
                    type="Lok Sabha",
                    total_electors=1462000,
                    total_votes_polled=1042500,
                    phase=2,
                ),
                ConstituencyModel(
                    id="pc_gandhinagar",
                    code="PC-06",
                    name="Gandhinagar",
                    name_hi="गांधीनगर",
                    state="Gujarat",
                    state_hi="गुजरात",
                    type="Lok Sabha",
                    total_electors=2150000,
                    total_votes_polled=1398000,
                    phase=3,
                ),
                ConstituencyModel(
                    id="pc_bangalore_south",
                    code="PC-26",
                    name="Bangalore South",
                    name_hi="बैंगलोर दक्षिण",
                    state="Karnataka",
                    state_hi="कर्नाटक",
                    type="Lok Sabha",
                    total_electors=2210400,
                    total_votes_polled=1198500,
                    phase=2,
                ),
            ]
            for c in featured:
                if db.query(ConstituencyModel).filter(ConstituencyModel.id == c.id).first() is None:
                    db.add(c)
            db.flush()

        seed_candidates = [
            ("cand_gbn_1", 1, "Dr. Mahesh Sharma", "डॉ. महेश शर्मा", "Bharatiya Janata Party (BJP)", "भारतीय जनता पार्टी", "lotus", "Lotus / कमल", "#E65100", "pc_gautam_buddha_nagar", 66, "M.B.B.S, KGMU Lucknow", "₹ 83.2 Crore", 0, "Noida International Airport Jewar & metro corridor"),
            ("cand_gbn_2", 2, "Dr. Mahendra Singh Nagar", "डॉ. महेंद्र सिंह नागर", "Samajwadi Party (SP)", "समाजवादी पार्टी", "bicycle", "Bicycle / साइकिल", "#D32F2F", "pc_gautam_buddha_nagar", 64, "M.S. Surgery", "₹ 14.5 Crore", 0, "Speedy flat registries & district hospital upgrade"),
            ("cand_gbn_3", 3, "Rajendra Singh Solanki", "राजेंद्र सिंह सोलंकी", "Bahujan Samaj Party (BSP)", "बहुजन समाज पार्टी", "elephant", "Elephant / हाथी", "#1A237E", "pc_gautam_buddha_nagar", 61, "Post Graduate, Meerut University", "₹ 8.9 Crore", 0, "Village connectivity & clean drinking water"),
            ("cand_gbn_nota", 4, "None of the Above (NOTA)", "इनमें से कोई नहीं (नोटा)", "Constitutional Ballot Option", "संवैधानिक विकल्प", "nota", "NOTA / नोटा", "#546E7A", "pc_gautam_buddha_nagar", 0, "Right to Reject", "N/A", 0, "Rule 49-O option"),
            ("cand_var_1", 1, "Narendra Modi", "नरेंद्र मोदी", "Bharatiya Janata Party (BJP)", "भारतीय जनता पार्टी", "lotus", "Lotus / कमल", "#E65100", "pc_varanasi", 75, "M.A. Political Science", "₹ 3.02 Crore", 0, "Gati Shakti & Kashi Corridor"),
            ("cand_var_2", 2, "Ajay Rai", "अजय राय", "Indian National Congress (INC)", "भारतीय राष्ट्रीय कांग्रेस", "hand", "Hand / हाथ", "#007AFF", "pc_varanasi", 54, "Graduate, BHU", "₹ 5.25 Crore", 4, "Youth employment & weaver economy"),
            ("cand_var_nota", 3, "None of the Above (NOTA)", "इनमें से कोई नहीं (नोटा)", "Constitutional Ballot Option", "संवैधानिक विकल्प", "nota", "NOTA / नोटा", "#546E7A", "pc_varanasi", 0, "Right to Reject", "N/A", 0, "Rule 49-O option"),
            ("cand_del_1", 1, "Bansuri Swaraj", "बांसुरी स्वराज", "Bharatiya Janata Party (BJP)", "भारतीय जनता पार्टी", "lotus", "Lotus / कमल", "#E65100", "pc_new_delhi", 41, "Barrister-at-Law (Oxford)", "₹ 19.3 Crore", 0, "Urban rejuvenation & fast-track courts"),
            ("cand_del_2", 2, "Somnath Bharti", "सोमनाथ भारती", "Aam Aadmi Party (AAP)", "आम आदमी पार्टी", "broom", "Broom / झाड़ू", "#00897B", "pc_new_delhi", 51, "M.Sc IIT Delhi, LL.B DU", "₹ 1.25 Crore", 2, "Mohalla clinics & 24x7 water"),
            ("cand_del_nota", 3, "None of the Above (NOTA)", "इनमें से कोई नहीं (नोटा)", "Constitutional Ballot Option", "संवैधानिक विकल्प", "nota", "NOTA / नोटा", "#546E7A", "pc_new_delhi", 0, "Right to Reject", "N/A", 0, "Rule 49-O option"),
            ("cand_way_1", 1, "Rahul Gandhi", "राहुल गांधी", "Indian National Congress (INC)", "भारतीय राष्ट्रीय कांग्रेस", "hand", "Hand / हाथ", "#007AFF", "pc_wayanad", 55, "M.Phil (Cambridge)", "₹ 20.4 Crore", 1, "Hill agriculture & NH-766 relief"),
            ("cand_way_nota", 2, "None of the Above (NOTA)", "इनमें से कोई नहीं (नोटा)", "Constitutional Ballot Option", "संवैधानिक विकल्प", "nota", "NOTA / नोटा", "#546E7A", "pc_wayanad", 0, "Right to Reject", "N/A", 0, "Rule 49-O option"),
            ("cand_gan_1", 1, "Amit Shah", "अमित शाह", "Bharatiya Janata Party (BJP)", "भारतीय जनता पार्टी", "lotus", "Lotus / कमल", "#E65100", "pc_gandhinagar", 61, "B.Sc Biochemistry", "₹ 36.8 Crore", 0, "GIFT City & riverfront phase 2"),
            ("cand_gan_nota", 2, "None of the Above (NOTA)", "इनमें से कोई नहीं (नोटा)", "Constitutional Ballot Option", "संवैधानिक विकल्प", "nota", "NOTA / नोटा", "#546E7A", "pc_gandhinagar", 0, "Right to Reject", "N/A", 0, "Rule 49-O option"),
            ("cand_blr_1", 1, "Tejasvi Surya", "तेजस्वी सूर्या", "Bharatiya Janata Party (BJP)", "भारतीय जनता पार्टी", "lotus", "Lotus / कमल", "#E65100", "pc_bangalore_south", 35, "B.A. LL.B", "₹ 4.1 Crore", 1, "Bengaluru Suburban Rail & lakes"),
            ("cand_blr_nota", 2, "None of the Above (NOTA)", "इनमें से कोई नहीं (नोटा)", "Constitutional Ballot Option", "संवैधानिक विकल्प", "nota", "NOTA / नोटा", "#546E7A", "pc_bangalore_south", 0, "Right to Reject", "N/A", 0, "Rule 49-O option"),
        ]
        for row in seed_candidates:
            if db.query(CandidateModel).filter(CandidateModel.id == row[0]).first() is None:
                db.add(
                    CandidateModel(
                        id=row[0],
                        serial_number=row[1],
                        name=row[2],
                        name_hi=row[3],
                        party=row[4],
                        party_hi=row[5],
                        party_symbol=row[6],
                        symbol_name=row[7],
                        party_color=row[8],
                        constituency_id=row[9],
                        age=row[10],
                        education=row[11],
                        declared_assets=row[12],
                        criminal_cases=row[13],
                        manifesto_highlight=row[14],
                    )
                )

        if db.query(VoterModel).filter(VoterModel.epic_number == "UPG9081245").first() is None:
            db.add(
                VoterModel(
                    id="voter_01",
                    epic_number="UPG9081245",
                    aadhaar_hash=hashlib.sha256(b"demo_seed:UPG9081245:9021").hexdigest(),
                    aadhaar_last4="9021",
                    full_name="Abhinandan Kumar",
                    full_name_hi="अभिनंदन कुमार",
                    father_name="Suresh Kumar",
                    dob="1998-05-18",
                    age=28,
                    gender="Male",
                    phone_masked="+91 98101 23456",
                    constituency_id="pc_gautam_buddha_nagar",
                    polling_station="PS-052, Cambridge School, Sector 27, Noida, Room 4",
                    has_voted=False,
                )
            )

        if db.query(CitizenGrievanceModel).count() == 0:
            db.add_all(
                [
                    CitizenGrievanceModel(
                        id="grv_seed_01",
                        tracking_id="CVG-2026-41028",
                        reporter_name="Abhinandan Kumar",
                        epic_number="UPG9081245",
                        constituency_id="pc_gautam_buddha_nagar",
                        booth_name="PS-052, Cambridge School, Sector 27, Noida",
                        category="Polling Queue & Accessibility",
                        description="Senior citizen ramp & drinking water counter requested outside Room 4 polling booth.",
                        status="Resolved",
                        officer_remark="Presiding Officer arranged wheelchair ramp & drinking water desk within 25 minutes.",
                    ),
                    CitizenGrievanceModel(
                        id="grv_seed_02",
                        tracking_id="CVG-2026-41094",
                        reporter_name="Rajesh Sharma",
                        epic_number="UPV7892143",
                        constituency_id="pc_varanasi",
                        booth_name="PS-142, Kashi Vidyapeeth Inter College, Room 3",
                        category="Model Code of Conduct (MCC) Violation",
                        description="Campaign posters spotted within 100-meter prohibited radius near main school gate.",
                        status="Open",
                    ),
                ]
            )

        if db.query(AuditLogModel).count() == 0:
            db.add_all(
                [
                    AuditLogModel(
                        id="log_01",
                        event_type="TAMPER_CHECK",
                        actor="Booth Officer 1",
                        details="EVM machine BU-01 and VVPAT paper slip box checked and ready for voting.",
                        checksum="e3b0c44298fc1c14",
                        status="Nominal",
                    ),
                    AuditLogModel(
                        id="log_02",
                        event_type="LEDGER_SYNC",
                        actor="Security Monitor",
                        details="All 4 election servers (Delhi, Hyderabad, Mumbai, Kolkata) connected and synced.",
                        checksum=GENESIS_ROOT[:16],
                        status="Nominal",
                    ),
                ]
            )

        db.commit()
    finally:
        db.close()


seed_default_data()

app = FastAPI(
    title="Digital e-Vote Online Indian Voting System API",
    description=(
        "Backend REST API built with Python, FastAPI, and SQL. "
        "Developed by Abhinandan Kumar, BCA Final Year Student at GL Bajaj Institute of Technology & Management (2024-2027)."
    ),
    version="1.1.0",
    contact={
        "name": "Abhinandan Kumar (GL Bajaj Institute of Technology & Management)",
        "email": "abhinandan1450@gmail.com",
    },
    docs_url="/docs",
    redoc_url="/redoc",
)

# Restrict CORS to explicit allowed origins (configure ALLOWED_ORIGINS on Vercel/production)
default_origins = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173"
allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", default_origins).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(voting_router)
app.include_router(admin_router)


@app.get("/")
def root():
    return {
        "project": "Digital e-Vote Online Indian Voting System",
        "developer": {
            "name": "Abhinandan Kumar",
            "course": "BCA Final Year Student",
            "institution": "GL Bajaj Institute of Technology & Management",
            "academic_year": "2024-2027",
            "email": "abhinandan1450@gmail.com",
        },
        "status": "RUNNING",
        "docs_url": "/docs",
        "admin_console_url": "/api/admin",
    }


@app.get("/api/v1/health")
def health_check():
    return {"status": "ok", "service": "digital-evote-api"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
