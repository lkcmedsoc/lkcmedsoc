# Builds "Budget and accounts.xlsx": one sheet that is the A2 budget before the activity and the B2 statement of accounts after it.
# Upload the result to the shared drive's Templates folder (it converts to a Google Sheet). Needs openpyxl.
# Usage: python3 build-budget.py OUT.xlsx
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation

out = sys.argv[1] if len(sys.argv) > 1 else "Budget and accounts.xlsx"
wb = Workbook()
ws = wb.active
ws.title = "Budget and accounts"

plum = "5B2A4A"
head = Font(bold=True, color="FFFFFF")
headfill = PatternFill("solid", fgColor=plum)
sub = Font(bold=True)
grey = PatternFill("solid", fgColor="F2F2F2")
note = Font(italic=True, color="666666", size=9)
thin = Side(style="thin", color="BBBBBB")
box = Border(left=thin, right=thin, top=thin, bottom=thin)
money = '"$"#,##0.00'

def header(row, labels):
    for i, t in enumerate(labels, start=1):
        c = ws.cell(row=row, column=i, value=t)
        c.font, c.fill, c.border = head, headfill, box
        c.alignment = Alignment(wrap_text=True, vertical="center")

def cells(row, n):
    for i in range(1, n + 1):
        ws.cell(row=row, column=i).border = box

SOURCES = ["LKCMedSoc Fund", "Subscription fees / SAO grant", "Student Activities Grant (SAG)", "SWC funds",
           "House Fund", "Sponsorship", "Donations", "Ticket or merchandise sales", "Other"]

ws["A1"] = "{{TERM}} LKCMedicine Students' Medical Society · {{AY}} · {{BODY}}{{COMMITTEE_SUFFIX}}"
ws["A1"].font = Font(size=9, color="666666")
ws["A2"] = "{{ACTIVITY}}: Budget and accounts"
ws["A2"].font = Font(size=14, bold=True)
ws["A3"] = ("Before the activity, fill in the Planned columns: this is the budget for the proposal. "
            "After it, fill in Actual, receipt, date and who paid: this is the statement of accounts. "
            "Keep the receipts in the activity's folder. Spending caps are on the Caps tab.")
ws["A3"].font = note
ws.merge_cells("A3:K3")
ws["A3"].alignment = Alignment(wrap_text=True)
ws.row_dimensions[3].height = 30

# ---- money in ----
r = 5
ws.cell(row=r, column=1, value="Money in").font = sub
r += 1
header(r, ["Source", "Conditions", "Planned", "Actual", "Notes"])
inc_first = r + 1
cond = {"LKCMedSoc Fund": "Caps on the Caps tab. Not for events past 10pm",
        "Subscription fees / SAO grant": "Funding Matrix caps; grant paid only after the post-event report",
        "Student Activities Grant (SAG)": "Project costs only; by application",
        "SWC funds": "Only when other sources are used up",
        "House Fund": "Expires 31 July",
        "Sponsorship": "Approved sponsor and F3 agreement",
        "Donations": "Through the University Advancement Office (F2)",
        "Ticket or merchandise sales": "SAO approval before sales; includes GST",
        "Other": ""}
for s in SOURCES:
    r += 1
    ws.cell(row=r, column=1, value=s)
    ws.cell(row=r, column=2, value=cond[s]).font = Font(size=9, color="666666")
    for c in (3, 4):
        ws.cell(row=r, column=c).number_format = money
    cells(r, 5)
inc_last = r
r += 1
ws.cell(row=r, column=1, value="Total money in").font = sub
ws.cell(row=r, column=3, value=f"=SUM(C{inc_first}:C{inc_last})").number_format = money
ws.cell(row=r, column=4, value=f"=SUM(D{inc_first}:D{inc_last})").number_format = money
for c in range(1, 6):
    ws.cell(row=r, column=c).fill = grey
    ws.cell(row=r, column=c).border = box
inc_total = r

# ---- money out ----
r += 2
ws.cell(row=r, column=1, value="Money out").font = sub
r += 1
header(r, ["Item", "Purpose", "Paid from", "Unit cost", "Qty", "Planned", "Actual", "Receipt no.", "Date", "Paid by (claimant)", "Notes"])
exp_first = r + 1
dv = DataValidation(type="list", formula1='"' + ",".join(s.replace(",", "") for s in SOURCES) + '"', allow_blank=True)
ws.add_data_validation(dv)
for i in range(20):
    r += 1
    if i == 0:
        ws.cell(row=r, column=1, value="e.g. Refreshments: sandwiches")
        ws.cell(row=r, column=2, value="Lunch for 10 helpers")
        ws.cell(row=r, column=3, value="LKCMedSoc Fund")
        ws.cell(row=r, column=4, value=10)
        ws.cell(row=r, column=5, value=10)
        for c in range(1, 12):
            ws.cell(row=r, column=c).font = Font(italic=True, color="888888")
    ws.cell(row=r, column=6, value=f'=IF(AND(D{r}="",E{r}=""),"",N(D{r})*N(E{r}))')
    for c in (4, 6, 7):
        ws.cell(row=r, column=c).number_format = money
    dv.add(ws.cell(row=r, column=3))
    cells(r, 11)
exp_last = r
r += 1
ws.cell(row=r, column=1, value="Total money out").font = sub
ws.cell(row=r, column=6, value=f"=SUM(F{exp_first + 1}:F{exp_last})").number_format = money
ws.cell(row=r, column=7, value=f"=SUM(G{exp_first + 1}:G{exp_last})").number_format = money
for c in range(1, 12):
    ws.cell(row=r, column=c).fill = grey
    ws.cell(row=r, column=c).border = box
exp_total = r

# ---- balance ----
r += 2
ws.cell(row=r, column=1, value="Balance").font = sub
r += 1
header(r, ["", "", "Planned", "Actual", ""])
r += 1
ws.cell(row=r, column=1, value="Money in minus money out")
ws.cell(row=r, column=3, value=f"=C{inc_total}-F{exp_total}").number_format = money
ws.cell(row=r, column=4, value=f"=D{inc_total}-G{exp_total}").number_format = money
ws.cell(row=r, column=5, value="Should be $0 unless this is a fundraiser").font = note
cells(r, 5)

# ---- by source ----
r += 2
ws.cell(row=r, column=1, value="By source").font = sub
r += 1
header(r, ["Source", "", "Planned in", "Actual in", "Planned out", "Actual out"])
for i, s in enumerate(SOURCES):
    r += 1
    src_row = inc_first + i
    key = s.replace(",", "")
    ws.cell(row=r, column=1, value=s)
    ws.cell(row=r, column=3, value=f"=C{src_row}")
    ws.cell(row=r, column=4, value=f"=D{src_row}")
    ws.cell(row=r, column=5, value=f'=SUMIF(C{exp_first + 1}:C{exp_last},"{key}",F{exp_first + 1}:F{exp_last})')
    ws.cell(row=r, column=6, value=f'=SUMIF(C{exp_first + 1}:C{exp_last},"{key}",G{exp_first + 1}:G{exp_last})')
    for c in range(3, 7):
        ws.cell(row=r, column=c).number_format = money
    cells(r, 6)

widths = [30, 34, 22, 12, 7, 13, 13, 14, 12, 20, 24]
for i, w in enumerate(widths, start=1):
    ws.column_dimensions[chr(64 + i)].width = w
ws.freeze_panes = "A5"

# ---- caps ----
cs = wb.create_sheet("Caps")
cs["A1"] = "Spending caps (Money bylaw 3.2 and 3.3). Spending from a source may not exceed its cap."
cs["A1"].font = sub
row = 3
def table(title, rows):
    global row
    cs.cell(row=row, column=1, value=title).font = sub
    row += 1
    for t in ("Item", "Cap"):
        c = cs.cell(row=row, column=1 if t == "Item" else 2, value=t)
        c.font, c.fill, c.border = head, headfill, box
    for a, b in rows:
        row += 1
        cs.cell(row=row, column=1, value=a).border = box
        cs.cell(row=row, column=2, value=b).border = box
    row += 2

table("LKCMedSoc Fund (set by the SWC, 5 March 2026). Not for events that run past 10pm.", [
    ("Appreciation, wellbeing, bonding, Dinner and Dance, seminars", "$48 a person"),
    ("Exam welfare pack", "$12 a person"),
    ("Attire", "$15 an item"),
    ("Meals", "Breakfast $10, lunch $20, dinner $30 a person; combined meals up to $40 or $50"),
    ("Trainer's honorarium", "$200"),
    ("Token of appreciation", "$20, and none if an honorarium is paid"),
    ("Lucky draw", "$1,000 an event: up to $600 prizes and $400 vouchers; 1st up to $200, 2nd $100, 3rd $50"),
])
table("Subscription fees and SAO grants (Funding Matrix, Student Organisation Playbook 6.1.4.2)", [
    ("Appreciation events, wellbeing, bonding, Dinner and Dance", "$15 a person"),
    ("Orientation", "$12 a person"),
    ("Exam welfare pack", "$5 a person"),
    ("Meals, before delivery and GST", "Tea $6, lunch $10, dinner $15 a person"),
    ("Merchandise", "$20 a piece for the Management Committee, $15 for committee members, $15 for a university-wide event T-shirt"),
    ("Token of appreciation", "$20 to $30 for club events"),
    ("Honorarium", "$200"),
    ("Lucky draw prizes", "Not allowed unless the SAO approves; sponsorship may fund them"),
])
table("Never paid from these sources (Money bylaw 3.4)", [
    ("Cash prizes", "Not allowed. Every prize winner signs an acknowledgement"),
    ("Vouchers or points for anyone's own use, personal items", "Not allowed"),
    ("A student teaching other students", "Food or a token of appreciation only"),
    ("Taxis from subscription fees", "Need a reason and SAO approval. Driving: $0.60/km, not petrol"),
])
cs.column_dimensions["A"].width = 58
cs.column_dimensions["B"].width = 70

wb.save(out)
print("saved", out)
