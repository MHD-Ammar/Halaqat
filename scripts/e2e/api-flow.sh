#!/usr/bin/env bash
# End-to-end API check for the student milestone flow and seasonal events admin.
set -u
API=${API:-http://127.0.0.1:3001/api}
PSQL="env PGTZ=UTC psql -h ${DB_HOST:-127.0.0.1} -p ${DB_PORT:-5432} -U ${DB_USER:-postgres} -d ${DB_NAME:?set DB_NAME} -Atc"
export PGPASSWORD="${DB_PASSWORD:-}"
TMP=${TMP_DIR:-$(mktemp -d)}
STU=f1111111-1111-4111-a111-111111111111
QUEST=q1111111-1111-4111-a111-111111111111
pass=0; fail=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1 (got: $2, want: $3)"; fail=$((fail+1)); fi; }

ADMIN=$(curl -s -X POST $API/auth/login -H 'content-type: application/json' -d '{"email":"admin@halaqat.test","password":"password123"}' | jq -r '.accessToken // .access_token // .token')
check "admin login" "$([ -n "$ADMIN" ] && [ "$ADMIN" != null ] && echo ok)" ok

CRED=$(curl -s -X POST $API/students/$STU/generate-credentials -H "authorization: Bearer $ADMIN")
U=$(echo "$CRED" | jq -r '.username'); PW=$(echo "$CRED" | jq -r '.password')
check "generate student credentials" "$([ -n "$U" ] && [ "$U" != null ] && echo ok)" ok

# Test setup: put the student 10 XP below level 2 (earned and balance), no milestones yet, quest not done today.
$PSQL "update student set total_xp=90, earned_xp=90, current_level=1 where id='$STU'; delete from student_milestones where student_id='$STU'; delete from quest_completion where student_id='$STU';" >/dev/null

STOK=$(curl -s -X POST $API/auth/student/login -H 'content-type: application/json' -d "{\"username\":\"$U\",\"password\":\"$PW\"}" | jq -r '.accessToken // .access_token // .token')
check "student login" "$([ -n "$STOK" ] && [ "$STOK" != null ] && echo ok)" ok

QID=$($PSQL "select id from quest where is_active order by xp_reward desc limit 1")
R=$(curl -s -X POST $API/student-portal/quests/$QID/complete -H "authorization: Bearer $STOK")
check "complete quest -> level up" "$(echo "$R" | jq -r '.levelUp // .data.levelUp')" true

DBM=$($PSQL "select count(*) from student_milestones where student_id='$STU'")
check "milestone row written" "$DBM" 1

M=$(curl -s $API/student-portal/milestones -H "authorization: Bearer $STOK")
check "GET milestones shows it" "$(echo "$M" | jq 'length')" 1
SMID=$(echo "$M" | jq -r '.[0].id')

XP_BEFORE=$($PSQL "select total_xp from student where id='$STU'")
C=$(curl -s -o $TMP/claim.json -w '%{http_code}' -X POST $API/student-portal/milestones/$SMID/claim -H "authorization: Bearer $STOK")
check "claim milestone HTTP" "$C" 201
XP_AFTER=$($PSQL "select total_xp from student where id='$STU'")
check "claim adds bonus XP (+100)" "$((XP_AFTER-XP_BEFORE))" 100
check "milestone marked claimed" "$($PSQL "select is_claimed from student_milestones where id='$SMID'")" t
C2=$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/student-portal/milestones/$SMID/claim -H "authorization: Bearer $STOK")
check "second claim rejected" "$C2" 400
# Level-up from a BONUS_XP claim unlocks every milestone the student now qualifies for
LVL=$($PSQL "select current_level from student where id='$STU'")
ELIG=$($PSQL "select count(*) from milestone_rewards m join student s on s.id='$STU' where m.target_level<=s.current_level and (m.mosque_id is null or m.mosque_id=s.mosque_id)")
check "bonus XP level-up unlocks milestones (level $LVL)" "$($PSQL "select count(*) from student_milestones where student_id='$STU'")" "$ELIG"
# Concurrent claims pay out once
$PSQL "update student_milestones set is_claimed=false where id='$SMID'; update student set total_xp=950, earned_xp=950, current_level=4 where id='$STU'" >/dev/null
XP0=$($PSQL "select total_xp from student where id='$STU'")
for i in 1 2 3 4 5; do curl -s -o $TMP/cc$i -w '%{http_code}\n' -X POST $API/student-portal/milestones/$SMID/claim -H "authorization: Bearer $STOK" & done > $TMP/cc_codes; wait
check "5 parallel claims -> one succeeds" "$(grep -c 201 $TMP/cc_codes)" 1
check "parallel claims add XP once" "$(( $($PSQL "select total_xp from student where id='$STU'") - XP0 ))" 100
check "bonus XP crossing 1000 -> level 5" "$($PSQL "select current_level from student where id='$STU'")" 5
check "level-5 milestone unlocked by the claim" "$($PSQL "select count(*) from student_milestones sm join milestone_rewards m on m.id=sm.milestone_id where sm.student_id='$STU' and m.target_level=5")" 1
check "no duplicate milestone rows" "$($PSQL "select count(*) from (select 1 from student_milestones group by student_id, milestone_id having count(*)>1) d")" 0

# A misconfigured BONUS_XP reward is refused and stays claimable
$PSQL "update milestone_rewards set reward_value='abc' where id=(select milestone_id from student_milestones where id='$SMID'); update student_milestones set is_claimed=false where id='$SMID'" >/dev/null
check "misconfigured reward -> 422" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/student-portal/milestones/$SMID/claim -H "authorization: Bearer $STOK")" 422
check "misconfigured claim rolled back" "$($PSQL "select is_claimed from student_milestones where id='$SMID'")" f
$PSQL "update milestone_rewards set reward_value='100' where id=(select milestone_id from student_milestones where id='$SMID'); update student_milestones set is_claimed=true where id='$SMID'" >/dev/null

# DOUBLE_XP store item: XP goes through level-up, milestones unlock, a chosen title is kept
DX=dddddddd-0000-4000-a000-0000000000e1
$PSQL "insert into store_item(id,name,name_ar,type,xp_cost,reward_value,mosque_id) select '$DX','Bonus','مكافأة','DOUBLE_XP',10,'200',mosque_id from student where id='$STU';
update student set total_xp=950, earned_xp=950, current_level=4, active_title='my_custom_title' where id='$STU';
delete from student_milestones sm using milestone_rewards m where m.id=sm.milestone_id and sm.student_id='$STU' and m.target_level=5" >/dev/null
check "buy DOUBLE_XP item" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/student-portal/store/$DX/purchase -H "authorization: Bearer $STOK")" 201
check "DOUBLE_XP: balance 950 - 10 + 200, earned 950 + 200, level from earned" "$($PSQL "select total_xp||'|'||earned_xp||'|'||current_level from student where id='$STU'")" "1140|1150|5"
check "DOUBLE_XP level-up unlocks level-5 milestone" "$($PSQL "select count(*) from student_milestones sm join milestone_rewards m on m.id=sm.milestone_id where sm.student_id='$STU' and m.target_level=5")" 1
check "chosen title kept on level-up" "$($PSQL "select active_title from student where id='$STU'")" my_custom_title
# Spending never lowers the level: a plain item (no XP back) takes the balance
# under level 5's threshold while everything earned stays above it
PLAIN=dddddddd-0000-4000-a000-0000000000e2
$PSQL "insert into store_item(id,name,name_ar,type,xp_cost,reward_value,mosque_id) select '$PLAIN','Plain','عادي','REAL_WORLD',10,'x',mosque_id from student where id='$STU';
update student set total_xp=1005 where id='$STU'" >/dev/null
check "a plain item bought with the balance" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/student-portal/store/$PLAIN/purchase -H "authorization: Bearer $STOK")" 201
check "level not lowered after spending: balance 995, earned and level kept" "$($PSQL "select total_xp||'|'||earned_xp||'|'||current_level from student where id='$STU'")" "995|1150|5"
$PSQL "update store_item set reward_value='double' where id='$DX'" >/dev/null
XPD=$($PSQL "select total_xp from student where id='$STU'")
check "misconfigured DOUBLE_XP item -> 422" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/student-portal/store/$DX/purchase -H "authorization: Bearer $STOK")" 422
check "student keeps XP after refused purchase" "$($PSQL "select total_xp from student where id='$STU'")" "$XPD"
# A frame the app can't draw (set up before the rule) isn't sold: XP is never taken for nothing
FR=$($PSQL "insert into store_item(name,name_ar,type,xp_cost,reward_value,mosque_id) select 'Old frame','إطار قديم','AVATAR_FRAME',10,'frame.png',mosque_id from student where id='$STU' returning id" | head -n1)
check "the broken frame item was made" "$([ -n "$FR" ] && echo yes)" yes
STORE=$(curl -s $API/student-portal/store -H "authorization: Bearer $STOK")
check "the student's store is read (a list with items)" "$(echo "$STORE" | jq 'if type=="array" then (length > 0) else false end')" true
check "store frame the app can't draw isn't listed" "$(echo "$STORE" | jq "[.[]|select(.id==\"$FR\")]|length")" 0
check "store frame the app can't draw -> 422" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/student-portal/store/$FR/purchase -H "authorization: Bearer $STOK")" 422
check "student keeps XP after the refused frame" "$($PSQL "select total_xp from student where id='$STU'")" "$XPD"
$PSQL "update store_item set deleted_at=now() where id='$FR'" >/dev/null

# Seasonal events admin flow (P1-4)
EV=$(curl -s -X POST $API/gamification/admin/events -H "authorization: Bearer $ADMIN" -H 'content-type: application/json' \
  -d '{"name":"Test event","nameAr":"حدث تجريبي","startsAt":"2026-12-01T00:00:00Z","endsAt":"2027-01-01T00:00:00Z","xpMultiplier":1.5}')
EVID=$(echo "$EV" | jq -r '.id')
check "create event" "$([ "$EVID" != null ] && echo ok)" ok
check "event has created_at" "$(echo "$EV" | jq -r 'has("createdAt")')" true
check "list events includes it" "$(curl -s $API/gamification/admin/events -H "authorization: Bearer $ADMIN" | jq --arg id "$EVID" '[.[]|select(.id==$id)]|length')" 1
AQ=$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/gamification/admin/events/$EVID/quests -H "authorization: Bearer $ADMIN" -H 'content-type: application/json' -d "{\"questId\":\"$QID\",\"bonusXp\":5}")
check "add quest to event" "$AQ" 201
check "event quests listed" "$(curl -s $API/gamification/admin/events/$EVID/quests -H "authorization: Bearer $ADMIN" | jq 'length')" 1
check "event_quest has timestamps" "$($PSQL "select count(*) from event_quest where event_id='$EVID' and created_at is not null and updated_at is not null")" 1
RQ=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE $API/gamification/admin/events/$EVID/quests/$QID -H "authorization: Bearer $ADMIN")
check "remove quest from event" "$RQ" 200
DE=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE $API/gamification/admin/events/$EVID -H "authorization: Bearer $ADMIN")
check "delete event" "$DE" 200
check "deleted event gone from list" "$(curl -s $API/gamification/admin/events -H "authorization: Bearer $ADMIN" | jq --arg id "$EVID" '[.[]|select(.id==$id)]|length')" 0

echo "RESULT: $pass passed, $fail failed"

exit $(( fail > 0 ))
