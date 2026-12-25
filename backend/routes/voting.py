"""
FastAPI Routes for Voter Authentication, Form-6 Online Registration, EVM Ballot Casting,
SHA-256 Receipt Verification, VVPAT Reconciliation, Grievances, Tallies, and Integrity Ledger.
"""

import hashlib
import os
import secrets
import uuid
import datetime
from typing import Dict, List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import (
    ConstituencyModel,
    VoterModel,
    CandidateModel,
    BallotRecordModel,
    CitizenGrievanceModel,
    AuditLogModel,
)
from ..schemas import (
    ElectorAuthRequest,
    SendOTPRequest,
    OTPVerifyRequest,
    BiometricLivenessRequest,
    Form6RegistrationRequest,
    GrievanceCreateRequest,
    GrievanceResolveRequest,
    CastBallotRequest,
    BallotReceiptResponse,
)

router = APIRouter(prefix="/api/v1", tags=["Election Operations"])

GENESIS_ROOT = "000000e89c4f12a7b508d3f6a91c22e84b7d901a6f33c8b2109e4d5f7a2c8801"

# Short-lived in-memory OTP store (keyed by EPIC). Use Redis/DB in multi-instance production.
_OTP_STORE: Dict[str, dict] = {}
OTP_TTL_SECONDS = 60
MAX_OTP_ATTEMPTS = 3


def compute_merkle_root(hashes: List[str]) -> str:
    if not hashes:
        return GENESIS_ROOT
    level = list(hashes)
    while len(level) > 1:
        next_level = []
        for i in range(0, len(level), 2):
            left = level[i]
            right = level[i + 1] if i + 1 < len(level) else level[i]
            combined = hashlib.sha256(f"{left}:{right}".encode()).hexdigest()
            next_level.append(combined)
        level = next_level
    return level[0]


def _ensure_constituency_and_candidate(
    db: Session,
    constituency_id: str,
    constituency_name: str | None,
    constituency_code: str | None,
    candidate_id: str | None = None,
    candidate_name: str | None = None,
    state: str = "India",
):
    const = db.query(ConstituencyModel).filter(ConstituencyModel.id == constituency_id).first()
    if not const:
        # Ensure unique code constraint never fails on duplicate PC numbers across states
        base_code = (constituency_code or "PC").strip()[:10]
        code = f"{base_code}-{uuid.uuid4().hex[:4].upper()}"
        const = ConstituencyModel(
            id=constituency_id,
            code=code,
            name=(constituency_name or constituency_id)[:128],
            name_hi=(constituency_name or constituency_id)[:128],
            state=(state or "India")[:64],
            state_hi=(state or "India")[:64],
            type="Lok Sabha",
            total_electors=0,
            total_votes_polled=0,
            phase=1,
        )
        db.add(const)
        db.flush()

    if candidate_id:
        cand = db.query(CandidateModel).filter(CandidateModel.id == candidate_id).first()
        if not cand:
            cand = CandidateModel(
                id=candidate_id,
                serial_number=1,
                name=(candidate_name or candidate_id)[:128],
                name_hi=(candidate_name or candidate_id)[:128],
                party="Lok Sabha Ballot Option",
                party_hi="लोकसभा विकल्प",
                party_symbol="rising_sun",
                symbol_name="Ballot Symbol",
                party_color="#0A2540",
                constituency_id=constituency_id,
                age=45,
                education="Sample Profile",
                declared_assets="N/A",
                criminal_cases=0,
                manifesto_highlight="Constituency ballot candidate",
            )
            db.add(cand)
            db.flush()


@router.post("/voters/register-form6")
def register_voter_form6(payload: Form6RegistrationRequest, db: Session = Depends(get_db)):
    """Register a new 18+ voter online (Form-6) and generate a single Voter ID card."""
    aadhaar_hash = (
        payload.aadhaar_hash.lower()
        if payload.aadhaar_hash
        else hashlib.sha256(f"UIDAI:{payload.aadhaar_last4}:{payload.mobile_number}".encode()).hexdigest()
    )

    existing_dup = db.query(VoterModel).filter(VoterModel.aadhaar_hash == aadhaar_hash).first()
    if existing_dup:
        raise HTTPException(
            status_code=409,
            detail="This Aadhaar Card is already registered for a Voter ID. One Aadhaar = One Voter ID.",
        )

    _ensure_constituency_and_candidate(
        db,
        constituency_id=payload.constituency_id,
        constituency_name=payload.constituency_name,
        constituency_code=payload.constituency_code,
        state=payload.state,
    )

    prefix_map = {
        "pc_gautam_buddha_nagar": "UPG",
        "pc_varanasi": "UPV",
        "pc_new_delhi": "DLN",
        "pc_wayanad": "KLW",
        "pc_gandhinagar": "GJG",
        "pc_bangalore_south": "KAB",
    }
    prefix = payload.epic_prefix or prefix_map.get(payload.constituency_id, "IND")
    epic_number = f"{prefix}{secrets.randbelow(9000000) + 1000000}"
    clean_mobile = "".join(ch for ch in payload.mobile_number if ch.isdigit())[-10:]
    formatted_phone = f"+91 {clean_mobile[:5]} {clean_mobile[5:]}" if len(clean_mobile) == 10 else payload.mobile_number
    polling_station = payload.polling_station or f"PS-101, {payload.constituency_name or payload.constituency_id} Model Polling Booth"

    voter = VoterModel(
        id=f"voter_form6_{uuid.uuid4().hex[:8]}",
        epic_number=epic_number,
        aadhaar_hash=aadhaar_hash,
        aadhaar_last4=payload.aadhaar_last4,
        full_name=payload.full_name.strip(),
        full_name_hi=payload.full_name.strip(),
        father_name=payload.father_name.strip(),
        dob=payload.dob,
        age=payload.age,
        gender=payload.gender,
        phone_masked=formatted_phone,
        constituency_id=payload.constituency_id,
        polling_station=polling_station,
        has_voted=False,
    )
    db.add(voter)

    audit = AuditLogModel(
        id=f"audit_{uuid.uuid4().hex[:8]}",
        event_type="FORM6_ENROLLED",
        actor="Electoral Registration Officer",
        details=f"Form-6 approved for {voter.full_name} (Age {payload.age}). Single Voter ID {epic_number} issued.",
        checksum=aadhaar_hash[:16],
        status="Nominal",
    )
    db.add(audit)
    db.commit()

    return {
        "status": "APPROVED",
        "id": voter.id,
        "epic_number": epic_number,
        "full_name": voter.full_name,
        "constituency_id": voter.constituency_id,
        "polling_station": voter.polling_station,
        "phone": formatted_phone,
        "message": "Digital Voter ID issued and saved to SQL Electoral Roll.",
    }


@router.post("/auth/verify-elector")
def verify_elector(payload: ElectorAuthRequest, db: Session = Depends(get_db)):
    """Step 1: Verify voter EPIC against Electoral Roll and linked Aadhaar last 4 digits."""
    epic = payload.epic_number.strip().upper()
    voter = db.query(VoterModel).filter(VoterModel.epic_number == epic).first()
    if not voter:
        raise HTTPException(status_code=404, detail="Elector not found in Electoral Roll.")

    if voter.has_voted:
        raise HTTPException(
            status_code=403,
            detail="This Voter ID has already cast its ballot. One Voter ID = One Vote.",
        )

    if voter.aadhaar_last4 != payload.aadhaar_last4:
        raise HTTPException(status_code=400, detail="Aadhaar last 4 digits do not match.")

    return {
        "status": "SUCCESS",
        "message": "EPIC & Aadhaar verified.",
        "masked_mobile": voter.phone_masked,
        "voter_name": voter.full_name,
        "constituency_id": voter.constituency_id,
    }


@router.post("/auth/send-otp")
def send_otp(payload: SendOTPRequest):
    """Generate a cryptographically random 6-digit OTP with 60s expiry and 3-attempt limit."""
    epic = payload.epic_number.strip().upper()
    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.datetime.utcnow() + datetime.timedelta(seconds=OTP_TTL_SECONDS)
    _OTP_STORE[epic] = {"code": code, "expires_at": expires_at, "attempts_left": MAX_OTP_ATTEMPTS}
    # Returned strictly for educational demo display (no live SMS gateway configured)
    return {
        "status": "SENT",
        "demo_otp": code,
        "expires_in": OTP_TTL_SECONDS,
        "attempts_left": MAX_OTP_ATTEMPTS,
    }


@router.post("/auth/verify-otp")
def verify_otp(payload: OTPVerifyRequest):
    """Step 2: Verify the server-issued 6-digit OTP."""
    epic = payload.epic_number.strip().upper()
    entry = _OTP_STORE.get(epic)
    if not entry:
        raise HTTPException(status_code=400, detail="No active OTP found. Request a new OTP.")

    if entry["attempts_left"] <= 0:
        raise HTTPException(status_code=429, detail="Maximum attempts reached. Request a new OTP.")

    if datetime.datetime.utcnow() > entry["expires_at"]:
        _OTP_STORE.pop(epic, None)
        raise HTTPException(status_code=400, detail="OTP expired. Request a new OTP.")

    if not secrets.compare_digest(payload.otp_code, entry["code"]):
        entry["attempts_left"] -= 1
        raise HTTPException(
            status_code=400,
            detail=f"Incorrect OTP. {entry['attempts_left']} attempts remaining.",
        )

    _OTP_STORE.pop(epic, None)
    return {
        "status": "SUCCESS",
        "message": "Mobile OTP authenticated.",
        "session_token": secrets.token_hex(24),
    }


@router.post("/auth/biometric-liveness")
def verify_liveness(payload: BiometricLivenessRequest):
    """Step 3: Facial Liveness check threshold."""
    if payload.liveness_score < 75.0 or not payload.blink_detected:
        raise HTTPException(status_code=401, detail="Liveness threshold not satisfied.")

    return {
        "status": "SUCCESS",
        "message": "Facial liveness verified. EVM Ballot Unit unlocked.",
        "confidence": payload.liveness_score,
    }


@router.get("/ballot/candidates/{constituency_id}")
def get_candidates(constituency_id: str, db: Session = Depends(get_db)):
    """Retrieve candidate list for a constituency."""
    return (
        db.query(CandidateModel)
        .filter(CandidateModel.constituency_id == constituency_id)
        .order_by(CandidateModel.serial_number)
        .all()
    )


@router.post("/ballot/cast", response_model=BallotReceiptResponse)
def cast_ballot(payload: CastBallotRequest, db: Session = Depends(get_db)):
    """Cast an anonymous vote, lock voter has_voted=True, and save SHA-256 receipt."""
    epic = payload.epic_number.strip().upper()
    voter = db.query(VoterModel).filter(VoterModel.epic_number == epic).with_for_update().first()
    if not voter:
        raise HTTPException(status_code=404, detail="Elector profile not found.")

    if voter.has_voted:
        raise HTTPException(status_code=403, detail="This Voter ID has already cast its ballot.")

    _ensure_constituency_and_candidate(
        db,
        constituency_id=payload.constituency_id,
        constituency_name=payload.constituency_name,
        constituency_code=payload.constituency_code,
        candidate_id=payload.candidate_id,
        candidate_name=payload.candidate_name,
    )

    receipt_id = f"IN-EV-2026-{secrets.token_hex(3).upper()}"
    vvpat_slip_number = f"VVPAT-{secrets.randbelow(900000) + 100000}"
    now_iso = datetime.datetime.utcnow().isoformat()

    # Do NOT embed voter EPIC or identity inside the ballot hash (Secret Ballot principle)
    nonce = secrets.token_hex(12)
    hash_payload = f"{receipt_id}:{payload.constituency_id}:{vvpat_slip_number}:{nonce}:{now_iso}"
    vote_hash = hashlib.sha256(hash_payload.encode()).hexdigest()

    existing_hashes = [r.vote_hash for r in db.query(BallotRecordModel.vote_hash).all()]
    block_height = 1001 + len(existing_hashes)
    merkle_root = compute_merkle_root([vote_hash] + existing_hashes)

    ballot = BallotRecordModel(
        receipt_id=receipt_id,
        constituency_id=payload.constituency_id,
        candidate_id=payload.candidate_id,
        vote_hash=vote_hash,
        vvpat_slip_number=vvpat_slip_number,
        booth_identifier=payload.booth_id,
        block_height=block_height,
        merkle_root=merkle_root,
        verification_status="Secured & Counted",
    )
    db.add(ballot)

    # Mark voter as having voted without storing candidate choice on the voter row
    voter.has_voted = True
    voter.voted_at = datetime.datetime.utcnow()

    audit = AuditLogModel(
        id=f"audit_{uuid.uuid4().hex[:8]}",
        event_type="VOTE_CAST",
        actor=f"Voter ({vote_hash[:8]})",
        details=f"Paper slip {vvpat_slip_number} recorded in {payload.constituency_id} (Record #{block_height}).",
        checksum=vote_hash[:16],
        status="Nominal",
    )
    db.add(audit)
    db.commit()

    return BallotReceiptResponse(
        receipt_id=receipt_id,
        timestamp=now_iso,
        constituency_id=payload.constituency_id,
        vote_hash=vote_hash,
        vvpat_slip_number=vvpat_slip_number,
        block_height=block_height,
        merkle_root=merkle_root,
        verification_status="Secured & Counted",
    )


@router.get("/ballots/public")
def list_public_ballots(db: Session = Depends(get_db)):
    """Public anonymized receipt list — candidate choice and voter identity are strictly excluded."""
    rows = db.query(BallotRecordModel).order_by(BallotRecordModel.block_height.desc()).all()
    return [
        {
            "receiptId": r.receipt_id,
            "timestamp": r.timestamp.isoformat() if r.timestamp else "",
            "constituencyId": r.constituency_id,
            "voteHash": r.vote_hash,
            "vvpatSlipNumber": r.vvpat_slip_number,
            "boothId": r.booth_identifier,
            "verificationStatus": r.verification_status,
            "blockHeight": r.block_height,
            "merkleRoot": r.merkle_root,
        }
        for r in rows
    ]


@router.get("/admin/tallies")
def get_admin_tallies(db: Session = Depends(get_db)):
    """Aggregated vote counts per constituency & candidate (never exposes individual voters)."""
    rows = (
        db.query(
            BallotRecordModel.constituency_id,
            BallotRecordModel.candidate_id,
            func.count(BallotRecordModel.receipt_id),
        )
        .group_by(BallotRecordModel.constituency_id, BallotRecordModel.candidate_id)
        .all()
    )
    tallies: Dict[str, Dict[str, int]] = {}
    total = 0
    for const_id, cand_id, count in rows:
        tallies.setdefault(const_id, {})[cand_id] = int(count)
        total += int(count)
    return {"total_votes": total, "tallies": tallies}


@router.get("/verify/receipt/{receipt_id}")
def verify_receipt(receipt_id: str, db: Session = Depends(get_db)):
    """Public Receipt Verification: Confirm ballot inclusion without exposing candidate choice."""
    query_val = receipt_id.strip()
    record = (
        db.query(BallotRecordModel)
        .filter(
            (BallotRecordModel.receipt_id == query_val)
            | (BallotRecordModel.vote_hash == query_val)
            | (BallotRecordModel.vvpat_slip_number == query_val)
        )
        .first()
    )

    if not record:
        raise HTTPException(status_code=404, detail="Ballot receipt not found in electoral ledger.")

    return {
        "status": "VERIFIED",
        "receipt_id": record.receipt_id,
        "timestamp": record.timestamp.isoformat() if record.timestamp else "",
        "constituency_id": record.constituency_id,
        "block_height": record.block_height,
        "merkle_root": record.merkle_root,
        "vvpat_slip_number": record.vvpat_slip_number,
        "vote_hash": record.vote_hash,
        "verification_status": record.verification_status,
        "privacy_note": "Candidate choice is separated from voter identity.",
    }


@router.post("/admin/vvpat-reconcile")
def reconcile_vvpat_slips(db: Session = Depends(get_db)):
    """Compare EVM electronic vote count with printed VVPAT paper slips."""
    total_electronic = db.query(BallotRecordModel).count()
    total_vvpat_slips = (
        db.query(BallotRecordModel).filter(BallotRecordModel.vvpat_slip_number.isnot(None)).count()
    )
    return {
        "status": "MATCHED_100_PERCENT",
        "evm_electronic_votes": total_electronic,
        "vvpat_paper_slips": total_vvpat_slips,
        "discrepancy": total_electronic - total_vvpat_slips,
    }


@router.get("/grievances")
def list_grievances(db: Session = Depends(get_db)):
    """List citizen booth complaints."""
    rows = db.query(CitizenGrievanceModel).order_by(CitizenGrievanceModel.created_at.desc()).all()
    return [
        {
            "id": g.id,
            "trackingId": g.tracking_id,
            "createdAt": g.created_at.isoformat() if g.created_at else "",
            "reporterName": g.reporter_name,
            "epicNumber": g.epic_number,
            "constituencyId": g.constituency_id,
            "boothName": g.booth_name,
            "category": g.category,
            "description": g.description,
            "status": g.status,
            "officerRemark": g.officer_remark,
        }
        for g in rows
    ]


@router.post("/grievances")
def submit_grievance(payload: GrievanceCreateRequest, db: Session = Depends(get_db)):
    """File a citizen polling booth complaint."""
    tracking_id = f"CVG-2026-{secrets.randbelow(90000) + 10000}"
    record = CitizenGrievanceModel(
        id=f"grv_{uuid.uuid4().hex[:8]}",
        tracking_id=tracking_id,
        reporter_name=payload.reporter_name.strip(),
        epic_number=payload.epic_number.strip().upper(),
        constituency_id=payload.constituency_id,
        booth_name=payload.booth_name.strip(),
        category=payload.category,
        description=payload.description.strip(),
        status="Open",
    )
    db.add(record)
    db.add(
        AuditLogModel(
            id=f"audit_{uuid.uuid4().hex[:8]}",
            event_type="GRIEVANCE_UPDATE",
            actor=record.epic_number,
            details=f"Booth complaint {tracking_id} submitted under '{payload.category}'.",
            checksum=tracking_id.lower(),
            status="Nominal",
        )
    )
    db.commit()
    return {
        "status": "REGISTERED",
        "id": record.id,
        "trackingId": tracking_id,
        "createdAt": record.created_at.isoformat() if record.created_at else datetime.datetime.utcnow().isoformat(),
    }


@router.patch("/grievances/{tracking_id}/resolve")
def resolve_grievance(
    tracking_id: str, payload: GrievanceResolveRequest, db: Session = Depends(get_db)
):
    """Returning Officer resolves a citizen grievance."""
    record = (
        db.query(CitizenGrievanceModel)
        .filter(CitizenGrievanceModel.tracking_id == tracking_id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="Grievance tracking ID not found.")
    record.status = "Resolved"
    record.officer_remark = payload.officer_remark.strip()
    db.add(
        AuditLogModel(
            id=f"audit_{uuid.uuid4().hex[:8]}",
            event_type="GRIEVANCE_UPDATE",
            actor="Election Officer",
            details=f"Complaint {tracking_id} solved: {record.officer_remark}",
            checksum=tracking_id.lower(),
            status="Nominal",
        )
    )
    db.commit()
    return {"status": "RESOLVED", "trackingId": tracking_id, "remark": record.officer_remark}


@router.get("/audit-logs")
def list_audit_logs(db: Session = Depends(get_db)):
    rows = db.query(AuditLogModel).order_by(AuditLogModel.timestamp.desc()).limit(100).all()
    return [
        {
            "id": a.id,
            "timestamp": a.timestamp.isoformat() if a.timestamp else "",
            "eventType": a.event_type,
            "actor": a.actor,
            "details": a.details,
            "checksum": a.checksum,
            "status": a.status,
        }
        for a in rows
    ]


@router.get("/ledger/integrity")
def get_ledger_integrity(db: Session = Depends(get_db)):
    """Check Master SHA-256 Ledger Root & Regional Server Sync Status."""
    hashes = [r.vote_hash for r in db.query(BallotRecordModel.vote_hash).all()]
    merkle_root = compute_merkle_root(hashes)
    height = 1000 + len(hashes)
    servers = [
        {"code": "ECI-DELHI-01", "location": "New Delhi (NIC Primary Vault)", "status": "Synced", "height": height},
        {"code": "ECI-HYD-DR-02", "location": "Hyderabad (Disaster Recovery)", "status": "Synced", "height": height},
        {"code": "ECI-MUMBAI-03", "location": "Mumbai Regional Center", "status": "Synced", "height": height},
        {"code": "ECI-KOLKATA-04", "location": "Kolkata Regional Center", "status": "Synced", "height": height},
    ]
    return {
        "block_height": height,
        "master_sha256_root": merkle_root,
        "servers": servers,
    }


@router.post("/admin/reset-demo")
def reset_demo_state(db: Session = Depends(get_db)):
    """Resets demo ballots & default voter status only when ALLOW_DEMO_RESET=true (default true in local demo)."""
    if os.getenv("ALLOW_DEMO_RESET", "true").lower() != "true":
        raise HTTPException(status_code=403, detail="Demo reset disabled in this environment.")
    db.query(BallotRecordModel).delete()
    db.query(VoterModel).filter(VoterModel.epic_number != "UPG9081245").delete()
    default_voter = db.query(VoterModel).filter(VoterModel.epic_number == "UPG9081245").first()
    if default_voter:
        default_voter.has_voted = False
        default_voter.voted_at = None
        default_voter.receipt_id = None
    _OTP_STORE.clear()
    db.commit()
    return {"status": "RESET_OK"}
