# Reads the tournament xlsx export and prints JSON: team totals, finished games, schedule, and what is due.
import sys, json, re, time, warnings
warnings.filterwarnings("ignore")
import openpyxl
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
now = float(sys.argv[2]) if len(sys.argv) > 2 else time.time()
ss = wb['Short Scoreboard + Player List']
teams, played, labels, partial = [], {}, [], []
for r in ss.iter_rows(min_row=1, max_row=80, values_only=True):
    b, c, d = r[1], r[2], r[3]
    if len(teams) < 6 and isinstance(b, str) and b != 'TEAMS' and isinstance(c, (int, float)) and isinstance(d, (int, float)):
        teams.append({'name': b, 'pts': float(c), 'wins': round(float(d), 3)})
    lab = r[22]
    if lab is None: continue
    lab = str(lab).replace('.0', '') if isinstance(lab, float) else str(lab)
    if not re.fullmatch(r'\d+[A-C]?', lab): continue
    labels.append(lab)
    if all(r[23 + j] for j in range(6)) and r[29] in ('Resistance', 'Spies'):
        played[lab] = {'win': r[29], 'w': [r[23 + j] for j in range(6)]}
    elif any(r[23 + j] for j in range(7)):
        partial.append(lab)
gs = wb['Games Schedule']
import datetime as dt
sched, day = {}, None
for r in gs.iter_rows(min_row=1, max_row=80, values_only=True):
    if isinstance(r[1], dt.datetime): day = r[1].date()
    if day and isinstance(r[2], (int, float)) and isinstance(r[4], dt.time):
        # Day and Time (PST) are Pacific standard time, UTC-8
        t = dt.datetime.combine(day, r[4], tzinfo=dt.timezone.utc) + dt.timedelta(hours=8)
        sched[int(r[2])] = int(t.timestamp())
# a game number is done when every label of it is played
nums = sorted({int(re.match(r'\d+', l).group()) for l in labels})
done = {n: all(l in played for l in labels if int(re.match(r'\d+', l).group()) == n) for n in nums}
last_done = max([n for n in nums if done[n]] or [0])
due = [n for n in nums if not done[n] and n in sched and sched[n] + 1200 <= now]
upcoming = [n for n in nums if not done[n] and n in sched and sched[n] + 1200 > now]
print(json.dumps({'teams': teams, 'played': sorted(played, key=lambda l: (int(re.match(r'\d+', l).group()), l)),
  'labels': labels, 'partial': partial, 'lastDone': last_done, 'due': due,
  'nextGame': upcoming[0] if upcoming else None, 'nextAt': sched[upcoming[0]] if upcoming else None,
  'complete': bool(nums) and all(done.values()), 'sched': sched, 'spies': sum(1 for v in played.values() if v['win'] == 'Spies')}))
