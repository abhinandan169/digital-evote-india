"""
Pydantic Request & Response Data Schemas for Digital e-Vote Online Indian Voting System API.
"""

from pydantic import BaseModel, Field
from typing import Optional, List


class ElectorAuthRequest(BaseModel):
    epic_number: str = Field(..., pattern=r"^[A-Z0-9]{6,16}$", description="Voter ID e.g. UPG9081245")
    aadhaar_last4: str = Field(..., pattern=r"^[0-9]{4}$", description="Last 4 digits of Aadhaar e.g. 9021")


class SendOTPRequest(BaseModel):
    epic_number: str = Field(..., min_length=6, max_length=16)


class OTPVerifyRequest(BaseModel):
    epic_number: str = Field(..., min_length=6, max_length=16)
    otp_code: str = Field(..., pattern=r"^[0-9]{6}$")


class BiometricLivenessRequest(BaseModel):
    epic_number: str = Field(..., min_length=6, max_length=16)
    liveness_score: float = Field(..., ge=0.0, le=100.0)
    blink_detected: bool = True


class Form6RegistrationRequest(BaseModel):
    full_name: str = Field(..., min_length=3, max_length=128)
    father_name: str = Field(..., min_length=3, max_length=128)
    dob: str = Field(..., min_length=8, max_length=16, description="YYYY-MM-DD")
    age: int = Field(..., ge=18, le=130, description="Must be 18+ under Article 326")
    gender: str = Field(..., pattern=r"^(Male|Female|Other)$")
    state: str = Field(default="Uttar Pradesh", max_length=64)
    constituency_id: str = Field(..., min_length=3, max_length=64)
    constituency_name: Optional[str] = Field(default=None, max_length=128)
    constituency_code: Optional[str] = Field(default=None, max_length=16)
    epic_prefix: Optional[str] = Field(default=None, pattern=r"^[A-Z]{2,4}$")
    aadhaar_last4: str = Field(..., pattern=r"^[0-9]{4}$")
    aadhaar_hash: Optional[str] = Field(default=None, pattern=r"^[a-fA-F0-9]{64}$")
    pan_masked: Optional[str] = Field(default=None, max_length=16)
    mobile_number: str = Field(..., min_length=10, max_length=15)
    polling_station: Optional[str] = Field(default=None, max_length=255)


class GrievanceCreateRequest(BaseModel):
    reporter_name: str = Field(..., min_length=2, max_length=128)
    epic_number: str = Field(..., min_length=6, max_length=16)
    constituency_id: str = Field(..., min_length=3, max_length=64)
    booth_name: str = Field(..., min_length=2, max_length=255)
    category: str = Field(..., min_length=2, max_length=64)
    description: str = Field(..., min_length=10, max_length=1000)


class GrievanceResolveRequest(BaseModel):
    officer_remark: str = Field(..., min_length=5, max_length=500)


class CastBallotRequest(BaseModel):
    epic_number: str = Field(..., min_length=6, max_length=16)
    constituency_id: str = Field(..., min_length=3, max_length=64)
    constituency_name: Optional[str] = Field(default=None, max_length=128)
    constituency_code: Optional[str] = Field(default=None, max_length=16)
    candidate_id: str = Field(..., min_length=3, max_length=64)
    candidate_name: Optional[str] = Field(default=None, max_length=128)
    booth_id: str = Field(..., min_length=2, max_length=128)
    session_token: Optional[str] = Field(default=None, max_length=128)


class BallotReceiptResponse(BaseModel):
    receipt_id: str
    timestamp: str
    constituency_id: str
    vote_hash: str
    vvpat_slip_number: str
    block_height: int = 1001
    merkle_root: str = ""
    verification_status: str


class CandidateSchema(BaseModel):
    id: str
    serial_number: int
    name: str
    name_hi: str
    party: str
    party_symbol: str
    symbol_name: str
    age: int
    education: str
    declared_assets: str
    criminal_cases: int
    manifesto_highlight: Optional[str] = None


class ConstituencyTallyResponse(BaseModel):
    constituency_id: str
    constituency_name: str
    total_votes: int
    candidates_tally: List[dict]
    leading_candidate: Optional[str]
    margin: int
