"""
Read-only Visual Backend Admin Console for Digital e-Vote FastAPI + SQL Database.
Serves:
  - GET /api/admin          -> Clean HTML dashboard (local & Vercel /api/* route)
  - GET /api/v1/admin/overview -> Privacy-safe SQL snapshot JSON (no aadhaar_hash, no voter-to-candidate link)
"""

import os
import secrets
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import HTMLResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from .database import DATABASE_URL, get_db
from .models import (
    AuditLogModel,
    BallotRecordModel,
    CandidateModel,
    CitizenGrievanceModel,
    ConstituencyModel,
    VoterModel,
)

admin_router = APIRouter(tags=["Backend Admin Console"])


def _mask_phone(phone: str) -> str:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if len(digits) >= 4:
        return f"+91 ••••••{digits[-4:]}"
    return "••••"


def _verify_admin_key(x_admin_key: Optional[str]) -> None:
    expected = os.getenv("ADMIN_DASHBOARD_KEY", "").strip()
    if not expected:
        return
    if not x_admin_key or not secrets.compare_digest(x_admin_key, expected):
        raise HTTPException(status_code=401, detail="Admin access key required.")


@admin_router.get("/api/v1/admin/overview")
def get_admin_overview(
    x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
    db: Session = Depends(get_db),
):
    """Return privacy-safe live snapshot of SQL tables for the backend viewer."""
    _verify_admin_key(x_admin_key)

    constituencies = db.query(ConstituencyModel).order_by(ConstituencyModel.name).all()
    const_map: Dict[str, str] = {c.id: f"{c.name} ({c.code})" for c in constituencies}

    candidates = db.query(CandidateModel).order_by(CandidateModel.constituency_id, CandidateModel.serial_number).all()
    voters = db.query(VoterModel).order_by(VoterModel.epic_number).all()
    ballots = db.query(BallotRecordModel).order_by(BallotRecordModel.block_height.desc()).all()
    grievances = db.query(CitizenGrievanceModel).order_by(CitizenGrievanceModel.created_at.desc()).all()
    audit_logs = db.query(AuditLogModel).order_by(AuditLogModel.timestamp.desc()).limit(100).all()

    tally_rows = (
        db.query(
            BallotRecordModel.constituency_id,
            BallotRecordModel.candidate_id,
            func.count(BallotRecordModel.receipt_id),
        )
        .group_by(BallotRecordModel.constituency_id, BallotRecordModel.candidate_id)
        .all()
    )
    tally_lookup: Dict[tuple, int] = {
        (cid, cand_id): int(cnt) for cid, cand_id, cnt in tally_rows
    }

    cand_tallies: List[dict] = []
    for cand in candidates:
        votes = tally_lookup.get((cand.constituency_id, cand.id), 0)
        cand_tallies.append(
            {
                "constituency": const_map.get(cand.constituency_id, cand.constituency_id),
                "serial": cand.serial_number,
                "name": cand.name,
                "party": cand.party,
                "votes": votes,
            }
        )
    cand_tallies.sort(key=lambda item: (item["constituency"], -item["votes"], item["serial"]))

    db_engine_label = "PostgreSQL" if DATABASE_URL.startswith("postgres") else "SQLite"
    if "tmp/" in DATABASE_URL:
        db_engine_label = "SQLite (Serverless /tmp)"

    return {
        "auth_required": bool(os.getenv("ADMIN_DASHBOARD_KEY", "").strip()),
        "db_engine": db_engine_label,
        "summary": {
            "voters": len(voters),
            "voted": sum(1 for v in voters if v.has_voted),
            "ballots": len(ballots),
            "constituencies": len(constituencies),
            "candidates": len(candidates),
            "open_grievances": sum(1 for g in grievances if g.status != "Resolved"),
            "total_grievances": len(grievances),
            "audit_logs": len(audit_logs),
        },
        "voters": [
            {
                "epic": v.epic_number,
                "name": v.full_name,
                "age": v.age,
                "gender": v.gender,
                "aadhaar": f"XXXX-XXXX-{v.aadhaar_last4}",
                "mobile": _mask_phone(v.phone_masked),
                "constituency": const_map.get(v.constituency_id, v.constituency_id),
                "booth": v.polling_station,
                "status": "Voted" if v.has_voted else "Not Voted",
                "voted_at": v.voted_at.isoformat() if v.voted_at else "-",
            }
            for v in voters
        ],
        "ballots": [
            {
                "block": b.block_height,
                "receipt_id": b.receipt_id,
                "constituency": const_map.get(b.constituency_id, b.constituency_id),
                "vvpat_slip": b.vvpat_slip_number,
                "vote_hash": b.vote_hash,
                "booth": b.booth_identifier,
                "status": b.verification_status,
                "timestamp": b.timestamp.isoformat() if b.timestamp else "-",
            }
            for b in ballots
        ],
        "tallies": cand_tallies,
        "constituencies": [
            {
                "code": c.code,
                "name": c.name,
                "state": c.state,
                "type": c.type,
                "electors": c.total_electors,
                "polled": c.total_votes_polled,
                "phase": c.phase,
            }
            for c in constituencies
        ],
        "grievances": [
            {
                "tracking_id": g.tracking_id,
                "category": g.category,
                "status": g.status,
                "reporter": g.reporter_name,
                "epic": g.epic_number,
                "booth": g.booth_name,
                "description": g.description,
                "remark": g.officer_remark or "-",
                "created_at": g.created_at.isoformat() if g.created_at else "-",
            }
            for g in grievances
        ],
        "audit_logs": [
            {
                "timestamp": a.timestamp.isoformat() if a.timestamp else "-",
                "event_type": a.event_type,
                "actor": a.actor,
                "details": a.details,
                "checksum": a.checksum,
                "status": a.status,
            }
            for a in audit_logs
        ],
    }


ADMIN_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Digital e-Vote — Backend Admin Console</title>
  <style>
    :root {
      --navy: #0a192f;
      --navy-light: #112240;
      --slate: #f8fafc;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --saffron: #ff9933;
      --green: #138808;
      --blue: #1d4ed8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--slate);
      color: var(--text);
    }
    .tricolor { display: flex; height: 4px; width: 100%; }
    .tricolor span:nth-child(1) { flex: 1; background: var(--saffron); }
    .tricolor span:nth-child(2) { flex: 1; background: #fff; }
    .tricolor span:nth-child(3) { flex: 1; background: var(--green); }
    header {
      background: var(--navy);
      color: #fff;
      padding: 16px 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border-bottom: 1px solid #1e293b;
    }
    .title { font-size: 18px; font-weight: 700; margin: 0; }
    .subtitle { font-size: 12px; color: #cbd5e1; margin-top: 2px; }
    .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .btn {
      background: #1e293b;
      color: #fff;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn:hover { background: #334155; }
    .btn.primary { background: #2563eb; border-color: #2563eb; }
    .btn.primary:hover { background: #1d4ed8; }
    .pill {
      font-size: 11px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.15);
      color: #6ee7b7;
      border: 1px solid rgba(16, 185, 129, 0.35);
    }
    main { max-width: 1280px; margin: 0 auto; padding: 20px; }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .card {
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .stat-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; }
    .stat-value { font-size: 24px; font-weight: 800; margin-top: 4px; color: var(--navy); }
    .privacy-note {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 12px;
      margin-bottom: 16px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 12px;
    }
    .tabs { display: flex; flex-wrap: wrap; gap: 6px; }
    .tab {
      border: 1px solid var(--border);
      background: #fff;
      color: #334155;
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .tab.active {
      background: var(--navy);
      color: #fff;
      border-color: var(--navy);
    }
    .search {
      padding: 8px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 12px;
      min-width: 220px;
      background: #fff;
    }
    .table-wrap {
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow-x: auto;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td {
      padding: 10px 12px;
      text-align: left;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: top;
      max-width: 320px;
      word-break: break-word;
    }
    th {
      background: #f8fafc;
      color: #475569;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-weight: 700;
      position: sticky;
      top: 0;
    }
    tr:hover td { background: #f8fafc; }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .badge.ok { background: #dcfce7; color: #166534; }
    .badge.warn { background: #fef3c7; color: #92400e; }
    .badge.info { background: #dbeafe; color: #1e40af; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
    .empty { padding: 36px; text-align: center; color: var(--muted); font-size: 13px; }
    .footer { font-size: 11px; color: var(--muted); margin-top: 14px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    .auth-box {
      max-width: 380px;
      margin: 60px auto;
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 24px;
      text-align: center;
    }
    .auth-box input { width: 100%; padding: 10px 12px; margin: 12px 0; border: 1px solid #cbd5e1; border-radius: 8px; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="tricolor"><span></span><span></span><span></span></div>
  <header>
    <div>
      <h1 class="title">Digital e-Vote — Live Backend Console</h1>
      <div class="subtitle" id="dbSubtitle">Connecting to SQL database...</div>
    </div>
    <div class="controls">
      <span class="pill" id="liveBadge">Live</span>
      <button class="btn" id="autoBtn" type="button">Auto Refresh: OFF</button>
      <button class="btn primary" id="refreshBtn" type="button">Refresh Data</button>
    </div>
  </header>

  <main>
    <div id="authBox" class="auth-box hidden">
      <h2 style="margin:0 0 6px;font-size:16px;">Admin Access Key Required</h2>
      <div style="font-size:12px;color:#64748b;">Enter ADMIN_DASHBOARD_KEY to view live database tables.</div>
      <input id="adminKeyInput" type="password" placeholder="Enter admin key" />
      <button id="unlockBtn" class="btn primary" style="width:100%;" type="button">Unlock Console</button>
      <div id="authErr" style="color:#dc2626;font-size:12px;margin-top:8px;"></div>
    </div>

    <div id="consoleArea">
      <div class="stats" id="statsGrid"></div>

      <div class="privacy-note">
        <strong>Secret Ballot Mode:</strong> Voter attendance and anonymous ballots are stored separately. Aadhaar hashes, full mobile numbers, and who voted for which candidate are never shown here.
      </div>

      <div class="toolbar">
        <div class="tabs" id="tabs"></div>
        <input id="searchInput" class="search" type="search" placeholder="Search current table..." />
      </div>

      <div class="table-wrap" id="tableWrap">
        <div class="empty">Loading live records...</div>
      </div>

      <div class="footer">
        <span id="lastUpdated">Last updated: -</span>
        <span id="rowCount">0 rows</span>
      </div>
    </div>
  </main>

  <script>
    const TABS = [
      { id: "voters", label: "Voter Attendance", cols: [["epic","EPIC"],["name","Name"],["age","Age"],["gender","Gender"],["aadhaar","Aadhaar"],["mobile","Mobile"],["constituency","Constituency"],["status","Status"],["voted_at","Voted At"]] },
      { id: "ballots", label: "Anonymous Ballots", cols: [["block","Block"],["receipt_id","Receipt ID"],["constituency","Constituency"],["vvpat_slip","VVPAT Slip"],["vote_hash","SHA-256 Hash"],["booth","Booth"],["status","Status"],["timestamp","Time"]] },
      { id: "tallies", label: "Vote Tallies", cols: [["constituency","Constituency"],["serial","#"],["name","Candidate"],["party","Party"],["votes","Votes"]] },
      { id: "constituencies", label: "Constituencies", cols: [["code","Code"],["name","Name"],["state","State"],["electors","Electors"],["polled","Votes Polled"],["phase","Phase"]] },
      { id: "grievances", label: "Complaints", cols: [["tracking_id","Tracking ID"],["category","Category"],["status","Status"],["reporter","Reporter"],["epic","EPIC"],["booth","Booth"],["description","Description"],["remark","Remark"]] },
      { id: "audit_logs", label: "Audit Logs", cols: [["timestamp","Time"],["event_type","Event"],["actor","Actor"],["details","Details"],["checksum","Checksum"],["status","Status"]] },
    ];

    let state = { data: null, tab: "voters", search: "", auto: false, timer: null, key: "" };

    function fmtTime(val) {
      if (!val || val === "-") return "-";
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
    }

    function renderStats(summary) {
      const grid = document.getElementById("statsGrid");
      grid.replaceChildren();
      const items = [
        ["Registered Voters", summary.voters],
        ["Voted Attendance", summary.voted],
        ["Anonymous Ballots", summary.ballots],
        ["Constituencies", summary.constituencies],
        ["Candidates", summary.candidates],
        ["Open Complaints", summary.open_grievances],
        ["Audit Logs", summary.audit_logs],
      ];
      items.forEach(([label, value]) => {
        const card = document.createElement("div");
        card.className = "card";
        const l = document.createElement("div");
        l.className = "stat-label";
        l.textContent = label;
        const v = document.createElement("div");
        v.className = "stat-value";
        v.textContent = String(value ?? 0);
        card.append(l, v);
        grid.appendChild(card);
      });
    }

    function renderTabs() {
      const wrap = document.getElementById("tabs");
      wrap.replaceChildren();
      TABS.forEach((t) => {
        const count = state.data ? (state.data[t.id] || []).length : 0;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tab" + (state.tab === t.id ? " active" : "");
        btn.textContent = `${t.label} (${count})`;
        btn.addEventListener("click", () => {
          state.tab = t.id;
          renderTabs();
          renderTable();
        });
        wrap.appendChild(btn);
      });
    }

    function renderCell(colKey, rawValue) {
      const td = document.createElement("td");
      const val = rawValue == null ? "-" : String(rawValue);
      if (colKey === "status") {
        const span = document.createElement("span");
        const low = val.toLowerCase();
        const isGood = low === "voted" || low === "resolved" || low === "nominal" || low.includes("secured");
        const isWarn = low === "open" || low === "alert" || low === "not voted";
        span.className = "badge " + (isGood ? "ok" : isWarn ? "warn" : "info");
        span.textContent = val;
        td.appendChild(span);
        return td;
      }
      if (colKey === "vote_hash" || colKey === "checksum" || colKey === "epic" || colKey === "receipt_id" || colKey === "tracking_id" || colKey === "vvpat_slip") {
        td.className = "mono";
        td.textContent = colKey === "vote_hash" && val.length > 20 ? val.slice(0, 18) + "…" : val;
        td.title = val;
        return td;
      }
      if (colKey === "timestamp" || colKey === "voted_at" || colKey === "created_at") {
        td.textContent = fmtTime(val);
        return td;
      }
      if (colKey === "electors" || colKey === "polled" || colKey === "votes") {
        const n = Number(rawValue);
        td.textContent = Number.isFinite(n) ? n.toLocaleString("en-IN") : val;
        td.style.fontWeight = "600";
        return td;
      }
      td.textContent = val;
      return td;
    }

    function renderTable() {
      const wrap = document.getElementById("tableWrap");
      wrap.replaceChildren();
      if (!state.data) return;

      const meta = TABS.find((t) => t.id === state.tab) || TABS[0];
      const allRows = state.data[meta.id] || [];
      const q = state.search.trim().toLowerCase();
      const rows = q
        ? allRows.filter((row) => meta.cols.some(([k]) => String(row[k] ?? "").toLowerCase().includes(q)))
        : allRows;

      document.getElementById("rowCount").textContent = `${rows.length} of ${allRows.length} rows`;

      if (rows.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty";
        empty.textContent = q ? "No matching records found." : "No records in this table yet.";
        wrap.appendChild(empty);
        return;
      }

      const table = document.createElement("table");
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      meta.cols.forEach(([, label]) => {
        const th = document.createElement("th");
        th.textContent = label;
        htr.appendChild(th);
      });
      thead.appendChild(htr);

      const tbody = document.createElement("tbody");
      rows.forEach((row) => {
        const tr = document.createElement("tr");
        meta.cols.forEach(([key]) => tr.appendChild(renderCell(key, row[key])));
        tbody.appendChild(tr);
      });

      table.append(thead, tbody);
      wrap.appendChild(table);
    }

    async function loadData() {
      const badge = document.getElementById("liveBadge");
      try {
        const headers = state.key ? { "X-Admin-Key": state.key } : {};
        const res = await fetch("/api/v1/admin/overview", { headers, cache: "no-store" });
        if (res.status === 401) {
          document.getElementById("authBox").classList.remove("hidden");
          document.getElementById("consoleArea").classList.add("hidden");
          document.getElementById("authErr").textContent = state.key ? "Invalid admin key." : "";
          badge.textContent = "Locked";
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        state.data = json;
        document.getElementById("authBox").classList.add("hidden");
        document.getElementById("consoleArea").classList.remove("hidden");
        document.getElementById("dbSubtitle").textContent = `FastAPI + ${json.db_engine} · Read-Only Database Viewer`;
        badge.textContent = "Connected";
        document.getElementById("lastUpdated").textContent = `Last updated: ${new Date().toLocaleTimeString()}`;
        renderStats(json.summary);
        renderTabs();
        renderTable();
      } catch (err) {
        badge.textContent = "Offline";
        document.getElementById("dbSubtitle").textContent = `Failed to load data: ${err.message}`;
      }
    }

    document.getElementById("refreshBtn").addEventListener("click", loadData);
    document.getElementById("searchInput").addEventListener("input", (e) => {
      state.search = e.target.value || "";
      renderTable();
    });
    document.getElementById("autoBtn").addEventListener("click", () => {
      state.auto = !state.auto;
      document.getElementById("autoBtn").textContent = `Auto Refresh: ${state.auto ? "ON (10s)" : "OFF"}`;
      if (state.timer) clearInterval(state.timer);
      if (state.auto) state.timer = setInterval(loadData, 10000);
    });
    document.getElementById("unlockBtn").addEventListener("click", () => {
      state.key = document.getElementById("adminKeyInput").value.trim();
      loadData();
    });

    loadData();
  </script>
</body>
</html>
"""


@admin_router.get("/api/admin", response_class=HTMLResponse)
def render_admin_console():
    """Serve clean visual read-only backend database console."""
    return HTMLResponse(content=ADMIN_HTML)
