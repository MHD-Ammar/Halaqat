#!/usr/bin/env bash
# Two-mosque isolation check for P0-3 (quests, milestones, achievements) and
# the admin gamification endpoints. Expects a freshly seeded DB and a running API
# started with a LOGIN_THROTTLE_LIMIT above its ~25 logins (run-all.sh uses 30)
# and without push keys (run-all.sh starts it so, whatever .env says).
set -u
API=${API:-http://127.0.0.1:3001/api}
PSQL="env PGTZ=UTC psql -h ${DB_HOST:-127.0.0.1} -p ${DB_PORT:-5432} -U ${DB_USER:-postgres} -d ${DB_NAME:?set DB_NAME} -Atc"
export PGPASSWORD="${DB_PASSWORD:-}"
TMP=${TMP_DIR:-$(mktemp -d)}
MA=00000000-0000-4000-a000-000000000001
MB=00000000-0000-4000-a000-0000000000b2
CB=00000000-0000-4000-a000-0000000000c2
STA=f1111111-1111-4111-a111-111111111111
STB=00000000-0000-4000-a000-0000000000d2
UNA=00000000-0000-4000-a000-0000000000d3
CA=11111111-2222-4333-a444-555555555555
TCH=bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb
pass=0; fail=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1 (got: $2, want: $3)"; fail=$((fail+1)); fi; }
J='content-type: application/json'
login() { curl -s -X POST $API/auth/login -H "$J" -d "{\"email\":\"$1\",\"password\":\"password123\"}" | jq -r '.accessToken // .access_token // .token'; }
slogin() { local c u p; c=$(curl -s -X POST $API/students/$1/generate-credentials -H "authorization: Bearer $2"); u=$(echo "$c"|jq -r .username); p=$(echo "$c"|jq -r .password)
  curl -s -X POST $API/auth/student/login -H "$J" -d "{\"username\":\"$u\",\"password\":\"$p\"}" | jq -r '.accessToken // .access_token // .token'; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

# --- Setup: a second mosque with its own admin, circle and student ---
$PSQL "
insert into mosque(id,name,code) values ('$MB','Test Mosque B','TESTB2');
insert into \"user\"(email,password,full_name,phone_number,role,mosque_id)
  select 'adminb@halaqat.test', password, 'Admin B', '0999000002', 'ADMIN', '$MB' from \"user\" where email='admin@halaqat.test';
insert into \"user\"(email,password,full_name,phone_number,role,mosque_id)
  select 'nomosque@halaqat.test', password, 'No Mosque', '0999000003', 'ADMIN', null from \"user\" where email='admin@halaqat.test';
insert into circle(id,name,mosque_id) values ('$CB','Circle B','$MB');
insert into student(id,name,circle_id,mosque_id,total_xp,earned_xp,current_level) values ('$STB','Student B','$CB','$MB',90,90,1);
insert into student(id,name,circle_id,mosque_id) values ('$UNA','Unassigned A',null,'$MA');
update student set total_xp=90, earned_xp=90, current_level=1 where id='$STA';
delete from student_milestones where student_id in ('$STA','$STB');
delete from quest_completion where student_id in ('$STA','$STB');" >/dev/null

AA=$(login admin@halaqat.test); AB=$(login adminb@halaqat.test); TA=$(login teacher@halaqat.test)
check "logins (admin A, admin B, teacher A)" "$([ "$AA" != null ] && [ "$AB" != null ] && [ "$TA" != null ] && echo ok)" ok
SA=$(slogin $STA "$AA"); SB=$(slogin $STB "$AB")
check "student logins (A, B)" "$([ "$SA" != null ] && [ "$SB" != null ] && echo ok)" ok

# --- Quests ---
QA=$(curl -s -X POST $API/gamification/admin/quests -H "authorization: Bearer $AA" -H "$J" \
  -d '{"title":"Mosque A quest","category":"QURAN","frequency":"DAILY","xpReward":5}' | jq -r .id)
check "admin A creates quest -> mosque A" "$($PSQL "select mosque_id from quest where id='$QA'")" "$MA"
check "admin B list hides A's quest" "$(curl -s $API/gamification/admin/quests -H "authorization: Bearer $AB" | jq --arg id "$QA" '[.[]|select(.id==$id)]|length')" 0
check "admin B list shows platform defaults" "$(curl -s $API/gamification/admin/quests -H "authorization: Bearer $AB" | jq '[.[]|select(.mosqueId==null)]|length')" "$($PSQL "select count(*) from quest where mosque_id is null")"
check "admin B cannot edit A's quest" "$(code -X PUT $API/gamification/admin/quests/$QA -H "authorization: Bearer $AB" -H "$J" -d '{"title":"hacked"}')" 404
check "admin B cannot delete A's quest" "$(code -X DELETE $API/gamification/admin/quests/$QA -H "authorization: Bearer $AB")" 404
QB=$(curl -s -X POST $API/gamification/admin/quests -H "authorization: Bearer $AB" -H "$J" \
  -d "{\"id\":\"$QA\",\"mosqueId\":\"$MA\",\"title\":\"hijack\",\"category\":\"QURAN\",\"frequency\":\"DAILY\",\"xpReward\":5}" | jq -r .id)
check "create with foreign id makes a new row" "$([ "$QB" != "$QA" ] && [ "$QB" != null ] && echo ok)" ok
check "A's quest untouched by that create" "$($PSQL "select title||'|'||mosque_id from quest where id='$QA'")" "Mosque A quest|$MA"
check "B's new quest is in mosque B" "$($PSQL "select mosque_id from quest where id='$QB'")" "$MB"
curl -s -o /dev/null -X PUT $API/gamification/admin/quests/$QA -H "authorization: Bearer $AA" -H "$J" -d "{\"mosqueId\":\"$MB\",\"title\":\"Mosque A quest 2\"}"
check "update cannot move quest to another mosque" "$($PSQL "select title||'|'||mosque_id from quest where id='$QA'")" "Mosque A quest 2|$MA"
check "student A sees A's quest" "$(curl -s $API/student-portal/quests -H "authorization: Bearer $SA" | jq --arg id "$QA" '[.. | objects | select(.id?==$id)]|length')" 1
check "student B does not see A's quest" "$(curl -s $API/student-portal/quests -H "authorization: Bearer $SB" | jq --arg id "$QA" '[.. | objects | select(.id?==$id)]|length')" 0
check "student B cannot complete A's quest" "$(code -X POST $API/student-portal/quests/$QA/complete -H "authorization: Bearer $SB")" 404

# --- Teacher quests get their circle's mosque ---
TQ=$(curl -s -X POST $API/teacher/quests -H "authorization: Bearer $TA" -H "$J" \
  -d "{\"title\":\"Teacher quest\",\"category\":\"QURAN\",\"frequency\":\"DAILY\",\"xpReward\":5,\"mosqueId\":\"$MB\"}" | jq -r .id)
check "teacher quest -> circle's mosque" "$($PSQL "select mosque_id from quest where id='$TQ'")" "$MA"
check "admin B list hides teacher A's quest" "$(curl -s $API/gamification/admin/quests -H "authorization: Bearer $AB" | jq --arg id "$TQ" '[.[]|select(.id==$id)]|length')" 0
# A teacher with two circles picks the circle; only their own circles are accepted
CA3=33333333-4444-4555-a666-777777777777; CA2=22222222-3333-4444-a555-666666666666
TQ3=$(curl -s -X POST $API/teacher/quests -H "authorization: Bearer $TA" -H "$J" \
  -d "{\"title\":\"Second circle quest\",\"category\":\"QURAN\",\"frequency\":\"DAILY\",\"xpReward\":5,\"circleId\":\"$CA3\"}" | jq -r .id)
check "teacher quest lands in the circle the teacher chose" "$($PSQL "select circle_id from quest where id='$TQ3'")" "$CA3"
check "teacher quest in another teacher's circle -> 404" "$(code -X POST $API/teacher/quests -H "authorization: Bearer $TA" -H "$J" -d "{\"title\":\"x\",\"category\":\"QURAN\",\"frequency\":\"DAILY\",\"xpReward\":5,\"circleId\":\"$CA2\"}")" 404
check "teacher quest in another mosque's circle -> 404" "$(code -X POST $API/teacher/quests -H "authorization: Bearer $TA" -H "$J" -d "{\"title\":\"x\",\"category\":\"QURAN\",\"frequency\":\"DAILY\",\"xpReward\":5,\"circleId\":\"$CB\"}")" 404

# The teacher dashboard can show one circle; the default is all of the teacher's circles
tds() { curl -s "$API/analytics/teacher-dashboard$1" -H "authorization: Bearer $TA" | jq -r .data.totalStudents; }
NA=$($PSQL "select count(*) from student where circle_id='$CA' and deleted_at is null"); N3=$($PSQL "select count(*) from student where circle_id='$CA3' and deleted_at is null")
check "teacher dashboard for one circle counts only its students" "$(tds "?circleId=$CA")|$(tds "?circleId=$CA3")|$(tds "")" "$NA|$N3|$((NA + N3))"
check "teacher dashboard for another teacher's or mosque's circle -> 404" "$(code "$API/analytics/teacher-dashboard?circleId=$CA2" -H "authorization: Bearer $TA")|$(code "$API/analytics/teacher-dashboard?circleId=$CB" -H "authorization: Bearer $TA")" "404|404"
check "teacher dashboard with a bad circle id -> 400" "$(code "$API/analytics/teacher-dashboard?circleId=nope" -H "authorization: Bearer $TA")" 400

# --- Milestones: a level-up only unlocks platform + own-mosque milestones ---
MSA=$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" \
  -d '{"title":"A only box","targetLevel":2,"rewardType":"BONUS_XP","rewardValue":"50"}' | jq -r .id)
check "admin A creates milestone -> mosque A" "$($PSQL "select mosque_id from milestone_rewards where id='$MSA'")" "$MA"
check "admin B list hides A's milestone" "$(curl -s $API/gamification/admin/milestones -H "authorization: Bearer $AB" | jq --arg id "$MSA" '[.[]|select(.id==$id)]|length')" 0
GQ=$($PSQL "select id from quest where mosque_id is null and circle_id is null and is_active order by xp_reward desc limit 1")
curl -s -o /dev/null -X POST $API/student-portal/quests/$GQ/complete -H "authorization: Bearer $SB"
check "student B levelled up" "$($PSQL "select current_level>1 from student where id='$STB'")" t
check "student B did not get A's milestone" "$($PSQL "select count(*) from student_milestones where student_id='$STB' and milestone_id='$MSA'")" 0
check "student B got the platform milestone" "$($PSQL "select count(*) from student_milestones sm join milestone_rewards m on m.id=sm.milestone_id where sm.student_id='$STB' and m.mosque_id is null and m.target_level=2")" 1
curl -s -o /dev/null -X POST $API/student-portal/quests/$GQ/complete -H "authorization: Bearer $SA"
check "student A got A's milestone" "$($PSQL "select count(*) from student_milestones where student_id='$STA' and milestone_id='$MSA'")" 1

# --- Reward titles never reuse a level title, and a title reward still reports the level ---
check "title milestone named like a level title refused" "$(code -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"x box","targetLevel":3,"rewardType":"TITLE","rewardValue":" Legend "}')" 400
check "milestone edit to a level title refused" "$(code -X PUT $API/gamification/admin/milestones/$MSA -H "authorization: Bearer $AA" -H "$J" -d '{"rewardType":"TITLE","rewardValue":"beginner"}')" 400
check "milestone unchanged after the refused edit" "$($PSQL "select reward_type||'|'||reward_value from milestone_rewards where id='$MSA'")" "BONUS_XP|50"
check "store title named like a level title refused" "$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -d '{"name":"Tt","nameAr":"تاج","type":"TITLE","xpCost":10,"rewardValue":"rising_hafiz","icon":"⭐"}' | jq -r '"\(.statusCode)|\(.message)"')" "400|This title is already a level title; choose another name"
ITL=$($PSQL "insert into store_item(name,name_ar,type,xp_cost,reward_value,icon,mosque_id) values ('Old','قديم','TITLE',10,'legend','⭐','$MA') returning id" | head -n1)
check "an older clashing item stays editable" "$(code -X PUT $API/gamification/admin/store-items/$ITL -H "authorization: Bearer $AA" -H "$J" -d '{"name":"Old","nameAr":"قديم","type":"TITLE","xpCost":20,"rewardValue":"legend","icon":"⭐"}')" 200

# --- A level gift says what it holds: its value is one the app can show and give ---
for bad in '"500xp"' '"-50"' '"100001"'; do
  check "extra-XP gift $bad refused" "$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d "{\"title\":\"g\",\"targetLevel\":91,\"rewardType\":\"BONUS_XP\",\"rewardValue\":$bad}" | jq -r '"\(.statusCode)|\(.message)"')" "400|Extra XP needs a whole number from 1 to 100000"
done
check "a gift with no type and a bad value refused" "$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"g","targetLevel":91,"rewardValue":"abc"}' | jq -r '"\(.statusCode)|\(.message)"')" "400|Extra XP needs a whole number from 1 to 100000"
check "frame gift the app can't draw refused" "$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"g","targetLevel":91,"rewardType":"AVATAR_FRAME","rewardValue":"frame.png"}' | jq -r '"\(.statusCode)|\(.message | startswith("A frame needs one of the app"))"')" "400|true"
check "title gift with no text refused" "$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"g","targetLevel":91,"rewardType":"TITLE","rewardValue":"  "}' | jq -r '"\(.statusCode)|\(.message)"')" "400|A title needs its text"
check "store frame the app can't draw refused" "$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -d '{"name":"Fr","nameAr":"إطار","type":"AVATAR_FRAME","xpCost":10,"rewardValue":"frame.png","icon":"🖼️"}' | jq -r '"\(.statusCode)|\(.message | startswith("A frame needs one of the app"))"')" "400|true"
check "extra-XP gift in Arabic digits taken, without its spaces" "$(code -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"g","targetLevel":92,"rewardType":"BONUS_XP","rewardValue":" ٣٠٠ "}')" 201
check "the gift's number stored without its spaces, in Western digits" "$($PSQL "select reward_value from milestone_rewards where mosque_id='$MA' and target_level=92")" "300"
OLDG=$($PSQL "insert into milestone_rewards(target_level,title,reward_type,reward_value,mosque_id) values (93,'Old','BONUS_XP','500xp ','$MA') returning id" | head -n1)
check "an older wrong gift can still be renamed" "$(code -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -d '{"title":"Renamed","rewardType":"BONUS_XP","rewardValue":"500xp "}')" 200
check "a gift renamed with its name alone" "$(code -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -d '{"title":"Renamed again"}')|$($PSQL "select title||'|'||reward_type from milestone_rewards where id='$OLDG'")" "200|Renamed again|BONUS_XP"
check "a gift's level can't be set to nothing, and says so once in Arabic" "$(curl -s -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -d '{"targetLevel":null}' | jq -r '"\(.statusCode)|\(.messageAr)"')" "400|مستوى الهدية عدد صحيح من 1 إلى 1000."
SI=$($PSQL "insert into store_item(name,name_ar,type,xp_cost,reward_value,icon,stock,mosque_id) values ('Pen','قلم','AVATAR_FRAME',10,'gold','🖼️',4,'$MA') returning id" | head -n1)
check "a store item renamed alone keeps its stock and reward" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"name":"Renamed item"}')|$($PSQL "select name||'|'||stock||'|'||reward_value from store_item where id='$SI'")" "200|Renamed item|4|gold"
check "a store item's icon can't be set to nothing" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"icon":null}')" 400
check "a store item's name can't be only spaces, and says why in Arabic" "$(curl -s -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"name":"  "}' | jq -r '"\(.statusCode)|\(.messageAr)"')" "400|الغرض يحتاج اسماً بالإنجليزية من 2 إلى 255 حرفاً."
check "a new store item's on-sale state can't be nothing" "$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -d '{"name":"Pp","nameAr":"قلم","type":"REAL_WORLD","xpCost":10,"rewardValue":"pen","icon":"✏️","isActive":null}' | jq -r '"\(.statusCode)|\(.message)"')" "400|Say whether the item is on sale"
check "a store item's price must be a whole number" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"xpCost":1.5}')" 400
check "a store item taken off sale stays off when asked again" "$(code -X PUT $API/gamification/admin/store-items/$SI/active -H "authorization: Bearer $AA" -H "$J" -d '{"isActive":false}')|$(code -X PUT $API/gamification/admin/store-items/$SI/active -H "authorization: Bearer $AA" -H "$J" -d '{"isActive":false}')|$($PSQL "select is_active from store_item where id='$SI'")" "200|200|f"
check "another mosque can't put this mosque's item on sale" "$(code -X PUT $API/gamification/admin/store-items/$SI/active -H "authorization: Bearer $AB" -H "$J" -d '{"isActive":true}')" 404
check "a new stock sent without the stock it was read at is refused" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"stock":9}')" 400
check "a stock read before a purchase isn't written over it" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"stock":9,"stockWas":99}')|$($PSQL "select stock from store_item where id='$SI'")" "409|4"
check "a stock read just now is written" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"stock":9,"stockWas":4}')|$($PSQL "select stock from store_item where id='$SI'")" "200|9"
IDL=$($PSQL "insert into store_item(mosque_id,name,name_ar,type,xp_cost,reward_value,icon) values ('$MA','Gone','ذاهب','REAL_WORLD',10,'x','✏️') returning id" | head -1)
FIRST=$(code -X DELETE $API/gamification/admin/store-items/$IDL -H "authorization: Bearer $AA"); WHEN=$($PSQL "select deleted_at from store_item where id='$IDL'")
check "an item deleted twice is a 404 the second time, and keeps its first time" "$FIRST|$(code -X DELETE $API/gamification/admin/store-items/$IDL -H "authorization: Bearer $AA")|$([ "$($PSQL "select deleted_at from store_item where id='$IDL'")" = "$WHEN" ] && echo same)" "200|404|same"
GDL=$($PSQL "insert into milestone_rewards(target_level,title,reward_type,reward_value,mosque_id) values (94,'Gone','BONUS_XP','10','$MA') returning id" | head -n1)
FIRST=$(code -X DELETE $API/gamification/admin/milestones/$GDL -H "authorization: Bearer $AA"); WHEN=$($PSQL "select deleted_at from milestone_rewards where id='$GDL'")
check "a gift deleted twice is a 404 the second time, and keeps its first time" "$FIRST|$(code -X DELETE $API/gamification/admin/milestones/$GDL -H "authorization: Bearer $AA")|$([ "$($PSQL "select deleted_at from milestone_rewards where id='$GDL'")" = "$WHEN" ] && echo same)" "200|404|same"
check "a store item's value sent without its kind is refused" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"rewardValue":"gold"}')" 400
check "a gift's value sent without its kind is refused" "$(code -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -d '{"rewardValue":"200"}')" 400
check "a gift's kind sent alone is refused, even when it is the same kind" "$(code -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -d '{"rewardType":"BONUS_XP"}')" 400
check "a store item's reward can't be only spaces" "$(code -X PUT $API/gamification/admin/store-items/$SI -H "authorization: Bearer $AA" -H "$J" -d '{"type":"REAL_WORLD","rewardValue":"  "}')" 400
# A save sent twice with one save key is made once; the key is the account's own
KEY="e2e-$(date +%s%N)-save-once"; SAVE='{"name":"Once","nameAr":"مرة","type":"REAL_WORLD","xpCost":10,"rewardValue":"pen","icon":"✏️"}'
ONE=$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $KEY" -d "$SAVE" | jq -r .id)
TWO=$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $KEY" -d "$SAVE" | jq -r .id)
check "a store item sent twice with one save key is made once" "$([ "$ONE" = "$TWO" ] && echo same)|$($PSQL "select count(*) from store_item where mosque_id='$MA' and name='Once' and deleted_at is null")" "same|1"
check "an answer given back from the earlier save says so" "$(curl -s -D - -o /dev/null -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $KEY" -d "$SAVE" | tr -d '\r' | grep -i '^idempotency-replayed:' | cut -d' ' -f2)" "true"
check "a save key used for another save is refused" "$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $KEY" -d '{"name":"Twice","nameAr":"مرتان","type":"REAL_WORLD","xpCost":10,"rewardValue":"pen","icon":"✏️"}' | jq -r '"\(.statusCode)|\(.messageAr)"')" "422|استُعمل مفتاح الحفظ هذا لحفظ آخر."
OTHER=$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AB" -H "$J" -H "Idempotency-Key: $KEY" -d "$SAVE" | jq -r '"\(.id)|\(.mosqueId)"')
check "another mosque's save with the same key is its own, never this mosque's answer" "$([ "${OTHER%%|*}" != "$ONE" ] && echo own)|${OTHER##*|}" "own|$MB"
$PSQL "update \"user\" set mosque_id='$MB' where email='admin@halaqat.test'" >/dev/null
MOVED=$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $KEY" -d "$SAVE" | jq -r .statusCode)
$PSQL "update \"user\" set mosque_id='$MA' where email='admin@halaqat.test'" >/dev/null
check "an account moved to another mosque never gets its old mosque's answer for a key" "$MOVED" "422"
RKEY="e2e-$(date +%s%N)-refused"
check "a refused save lets its key go, so the corrected save can use it" "$(code -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $RKEY" -d '{"name":"Pp","nameAr":"قلم"}')|$(code -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $RKEY" -d "$SAVE")" "400|201"
check "a route that keeps no save keys ignores the header" "$(code -X PUT $API/gamification/admin/store-items/$SI/active -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: bad key" -d '{"isActive":false}')" 200
check "a save key that isn't a random id is refused" "$(code -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: bad key" -d "$SAVE")" 400
GKEY="e2e-$(date +%s%N)-gift-once"
G1=$(curl -s -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $GKEY" -d '{"title":"Once gift"}' | jq -r .title)
check "a gift edit sent twice with one key gives the same answer" "$G1|$(curl -s -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -H "Idempotency-Key: $GKEY" -d '{"title":"Once gift"}' | jq -r .title)" "Once gift|Once gift"
$PSQL "update store_item set deleted_at=now() where name='Once' and mosque_id in ('$MA','$MB')" >/dev/null
# (a refused create that got through anyway leaves no item for the later store checks)
$PSQL "update store_item set deleted_at=now() where mosque_id='$MA' and (name in ('Tt','Fr','Pp') or id='$SI')" >/dev/null
check "a gift's kind changed without its new value is refused" "$(code -X PUT $API/gamification/admin/milestones/$OLDG -H "authorization: Bearer $AA" -H "$J" -d '{"rewardType":"TITLE"}')" 400
check "a gift with no value says only that" "$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"G","targetLevel":91,"rewardType":"BONUS_XP"}' | jq -r .message)" "A gift needs what it gives"
check "a gift's value of another kind isn't called missing" "$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"G","targetLevel":91,"rewardValue":true}' | jq -r .message)" "What the gift gives is text of up to 255 characters"
check "a gift named with spaces only refused" "$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" -d '{"title":"  ","targetLevel":91,"rewardValue":"100"}' | jq -r '"\(.statusCode)|\(.message)"')" "400|A gift needs a name of 1 to 255 characters"
$PSQL "update milestone_rewards set deleted_at=now() where mosque_id='$MA' and target_level in (91,92,93)" >/dev/null
$PSQL "update store_item set deleted_at=now() where id='$ITL'" >/dev/null # keep later store checks off this test row
ISA=$(curl -s -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -d '{"name":"Hidden","nameAr":"مخفي","type":"REAL_WORLD","xpCost":10,"rewardValue":"x","icon":"🎁","isActive":false,"maxPerStudent":null,"stock":null,"minLevel":1}' | jq -r .id)
check "admin form can create an item with isActive" "$($PSQL "select is_active from store_item where id='$ISA'")" f
check "store title with its own name accepted" "$(code -X POST $API/gamification/admin/store-items -H "authorization: Bearer $AA" -H "$J" -d '{"name":"Knight","nameAr":"فارس","type":"TITLE","xpCost":10,"rewardValue":"فارس الحلقة","icon":"⭐"}')" 201
MST=$(curl -s -X POST $API/gamification/admin/milestones -H "authorization: Bearer $AA" -H "$J" \
  -d '{"title":"Title box","targetLevel":1,"rewardType":"TITLE","rewardValue":"فارس الحلقة"}' | jq -r .id)
SMT=$($PSQL "insert into student_milestones(student_id,milestone_id,is_claimed,unlocked_at) values ('$STA','$MST',false,now()) returning id" | head -n1)
check "title reward reply carries the XP and level" "$(curl -s -X POST $API/student-portal/milestones/$SMT/claim -H "authorization: Bearer $SA" | jq -r '"\(.newTotalXp)|\(.newLevel)"')" "$($PSQL "select total_xp||'|'||current_level from student where id='$STA'")"
check "title reward applied" "$($PSQL "select active_title from student where id='$STA'")" "فارس الحلقة"

# --- Achievements ---
ACA=$(curl -s -X POST $API/gamification/admin/achievements -H "authorization: Bearer $AA" -H "$J" \
  -d '{"title":"A only badge","description":"x","badgeIcon":"🏅","criteriaType":"TOTAL_XP","criteriaTarget":999999}' | jq -r .id)
check "admin A creates achievement -> mosque A" "$($PSQL "select mosque_id from achievement where id='$ACA'")" "$MA"
check "student B achievements hide A's" "$(curl -s $API/student-portal/achievements -H "authorization: Bearer $SB" | jq --arg id "$ACA" '[.. | objects | select(.id?==$id)]|length')" 0
check "student A achievements show A's" "$(curl -s $API/student-portal/achievements -H "authorization: Bearer $SA" | jq --arg id "$ACA" '[.. | objects | select(.id?==$id)]|length')" 1
check "no new streak badge: the daily streak is gone" "$(code -X POST $API/gamification/admin/achievements -H "authorization: Bearer $AA" -H "$J" -d '{"title":"A streak badge","description":"x","badgeIcon":"🔥","criteriaType":"STREAK_DAYS","criteriaTarget":99}')" 400
ACS=$($PSQL "insert into achievement(mosque_id,title,description,badge_icon,criteria_type,criteria_target) values ('$MA','Old streak badge','x','🔥','STREAK_DAYS',99) returning id" | head -1)
check "an old streak badge not earned is hidden" "$(curl -s $API/student-portal/achievements -H "authorization: Bearer $SA" | jq --arg id "$ACS" '[.. | objects | select(.id?==$id)]|length')" 0

# --- Store items and seasonal events ---
check "admin B store list hides A's items" "$(curl -s $API/gamification/admin/store-items -H "authorization: Bearer $AB" | jq "[.[]|select(.mosqueId==\"$MA\")]|length")" 0
EVA=$(curl -s -X POST $API/gamification/admin/events -H "authorization: Bearer $AA" -H "$J" \
  -d '{"name":"A event","nameAr":"حدث","startsAt":"2026-12-01T00:00:00Z","endsAt":"2027-01-01T00:00:00Z","xpMultiplier":1.5}' | jq -r .id)
check "admin B cannot list A's event quests" "$(code $API/gamification/admin/events/$EVA/quests -H "authorization: Bearer $AB")" 404
check "admin B cannot add a quest to A's event" "$(code -X POST $API/gamification/admin/events/$EVA/quests -H "authorization: Bearer $AB" -H "$J" -d "{\"questId\":\"$QB\"}")" 404
check "admin A cannot add B's quest to own event" "$(code -X POST $API/gamification/admin/events/$EVA/quests -H "authorization: Bearer $AA" -H "$J" -d "{\"questId\":\"$QB\"}")" 404
check "admin A adds own quest to own event" "$(code -X POST $API/gamification/admin/events/$EVA/quests -H "authorization: Bearer $AA" -H "$J" -d "{\"questId\":\"$QA\"}")" 201
check "admin B cannot remove it" "$(code -X DELETE $API/gamification/admin/events/$EVA/quests/$QA -H "authorization: Bearer $AB")" 404
curl -s -o /dev/null -X PUT $API/gamification/admin/events/$EVA -H "authorization: Bearer $AA" -H "$J" -d "{\"mosqueId\":\"$MB\",\"name\":\"A event 2\"}"
check "event update cannot change mosque" "$($PSQL "select name||'|'||mosque_id from seasonal_event where id='$EVA'")" "A event 2|$MA"

# --- Review fixes ---
AN=$(login nomosque@halaqat.test)
check "admin with no mosque is refused" "$(code $API/gamification/admin/quests -H "authorization: Bearer $AN")" 403
check "admin with no mosque cannot create" "$(code -X POST $API/gamification/admin/quests -H "authorization: Bearer $AN" -H "$J" -d '{"title":"x","category":"QURAN","frequency":"DAILY","xpReward":5}')" 403
check "admin A cannot target mosque B's circle" "$(code -X POST $API/gamification/admin/quests -H "authorization: Bearer $AA" -H "$J" -d "{\"title\":\"x\",\"category\":\"QURAN\",\"frequency\":\"DAILY\",\"xpReward\":5,\"circleId\":\"$CB\"}")" 404
check "admin A cannot move own quest to B's circle" "$(code -X PUT $API/gamification/admin/quests/$QA -H "authorization: Bearer $AA" -H "$J" -d "{\"circleId\":\"$CB\"}")" 404
curl -s -o /dev/null -X PUT $API/gamification/admin/quests/$QA -H "authorization: Bearer $AA" -H "$J" -d '{"isActive":false}'
check "inactive foreign quest still looks missing (404)" "$(code -X POST $API/student-portal/quests/$QA/complete -H "authorization: Bearer $SB")" 404
XPB=$($PSQL "select earned_xp from student where id='$STB'")
ACX=$(curl -s -X POST $API/gamification/admin/achievements -H "authorization: Bearer $AB" -H "$J" \
  -d "{\"title\":\"XP badge\",\"description\":\"x\",\"badgeIcon\":\"⭐\",\"criteriaType\":\"TOTAL_XP\",\"criteriaTarget\":$((XPB+1))}" | jq -r .id)
GQ2=$($PSQL "select id from quest where mosque_id is null and circle_id is null and is_active and target<=1 and id<>'$GQ' order by xp_reward desc limit 1")
curl -s -o /dev/null -X POST $API/student-portal/quests/$GQ2/complete -H "authorization: Bearer $SB"
check "TOTAL_XP badge unlocks on the quest that crosses it" "$($PSQL "select count(*) from student_achievement where student_id='$STB' and achievement_id='$ACX'")" 1

# === P0-1: core modules scoped to the caller's mosque ===
H() { echo "authorization: Bearer $1"; }
T2=$(login teacher2@halaqat.test); EXA=$(login examiner@halaqat.test)

# --- Users ---
check "admin B user list hides A's staff" "$(curl -s $API/users -H "$(H $AB)" | jq '[.. | objects | select(.email?=="teacher@halaqat.test")]|length')" 0
check "admin B cannot edit A's teacher" "$(code -X PATCH $API/users/$TCH -H "$(H $AB)" -H "$J" -d '{"fullName":"hacked"}')" 404
check "admin B cannot change A's teacher role" "$(code -X PATCH $API/users/$TCH -H "$(H $AB)" -H "$J" -d '{"role":"ADMIN"}')" 404
check "a staff account can't be made a student (new or changed), and the old role route is gone" "$(code -X POST $API/users -H "$(H $AA)" -H "$J" -d '{"email":"st@halaqat.test","password":"secret123","fullName":"طالب","phoneNumber":"0999000111","role":"STUDENT"}')|$(code -X PATCH $API/users/$TCH -H "$(H $AA)" -H "$J" -d '{"role":"STUDENT"}')|$(code -X PATCH $API/users/$TCH/role -H "$(H $AA)" -H "$J" -d '{"role":"ADMIN"}')" "400|400|404"
AAID=$(curl -s $API/auth/profile -H "$(H $AA)" | jq -r .user.id)
check "an admin can't take away their own admin role or remove their own account" "$(code -X PATCH $API/users/$AAID -H "$(H $AA)" -H "$J" -d '{"role":"TEACHER"}')|$(code -X DELETE $API/users/$AAID -H "$(H $AA)")|$($PSQL "select role||'|'||(deleted_at is null) from \"user\" where id='$AAID'")" "400|400|ADMIN|true"
# Two admins demoting each other at once: one is refused, so the mosque keeps an admin
AX=$(curl -s -X POST $API/users -H "$(H $AA)" -H "$J" -d '{"email":"admin-x@halaqat.test","password":"secret123","fullName":"مدير ثان","phoneNumber":"0999000222","role":"ADMIN"}' | jq -r '.data.id // .id')
AXT=$(curl -s -X POST $API/auth/login -H "$J" -d '{"email":"admin-x@halaqat.test","password":"secret123"}' | jq -r .accessToken)
code -X PATCH $API/users/$AAID -H "$(H $AXT)" -H "$J" -d '{"role":"TEACHER"}' > $TMP/demote1 &
code -X PATCH $API/users/$AX -H "$(H $AA)" -H "$J" -d '{"role":"TEACHER"}' > $TMP/demote2 &
wait
check "two admins demoting each other at once leave one admin (the other is refused)" "$(echo "$(cat $TMP/demote1) $(cat $TMP/demote2)" | tr ' ' '\n' | grep -c '^200$')|$($PSQL "select count(*) from \"user\" where mosque_id='$MA' and role='ADMIN' and deleted_at is null and id in ('$AAID','$AX')")" "1|1"
# Put things back for the checks after: admin A stays the admin, the second one goes
$PSQL "update \"user\" set role='ADMIN' where id='$AAID'" >/dev/null
curl -s -o /dev/null -X DELETE $API/users/$AX -H "$(H $AA)"
check "admin B cannot reset A's teacher password" "$(code -X PATCH $API/users/$TCH/reset-password -H "$(H $AB)" -H "$J" -d '{"password":"hacked123"}')" 404
check "admin B cannot delete A's teacher" "$(code -X DELETE $API/users/$TCH -H "$(H $AB)")" 404
check "A's teacher unchanged" "$($PSQL "select full_name||'|'||role||'|'||(deleted_at is null) from \"user\" where id='$TCH'")" "$($PSQL "select full_name from \"user\" where id='$TCH'")|TEACHER|true"
NU=$(curl -s -X POST $API/users -H "$(H $AB)" -H "$J" -d "{\"email\":\"newb@halaqat.test\",\"password\":\"password123\",\"fullName\":\"New B\",\"phoneNumber\":\"0999000004\",\"role\":\"TEACHER\",\"mosqueId\":\"$MA\"}" | jq -r '.id // .user.id')
check "admin B new user lands in mosque B" "$($PSQL "select mosque_id from \"user\" where email='newb@halaqat.test'")" "$MB"

# --- Students ---
check "admin B cannot read A's student" "$(code $API/students/$STA -H "$(H $AB)")" 404
check "admin B cannot read A's student profile" "$(code $API/students/$STA/profile -H "$(H $AB)")" 404
check "admin B cannot edit A's student" "$(code -X PATCH $API/students/$STA -H "$(H $AB)" -H "$J" -d '{"name":"hacked"}')" 404
check "admin B cannot move A's student to B's circle" "$(code -X PATCH $API/students/$STA -H "$(H $AB)" -H "$J" -d "{\"circleId\":\"$CB\"}")" 404
check "admin A cannot move own student to B's circle" "$(code -X PATCH $API/students/$STA -H "$(H $AA)" -H "$J" -d "{\"circleId\":\"$CB\"}")" 404
check "admin B cannot reset A's student password" "$(code -X POST $API/students/$STA/generate-credentials -H "$(H $AB)")" 404
check "other teacher cannot reset A's student password" "$(code -X POST $API/students/$STA/generate-credentials -H "$(H $T2)")" 403
check "admin B cannot delete A's student" "$(code -X DELETE $API/students/$STA -H "$(H $AB)")" 404
check "A's student unchanged" "$($PSQL "select circle_id||'|'||(deleted_at is null) from student where id='$STA'")" "$CA|true"
check "admin B student list hides A's" "$(curl -s "$API/students?limit=50" -H "$(H $AB)" | jq "[.data[]|select(.mosqueId!=\"$MB\")]|length")" 0
check "admin B search hides A's students" "$(curl -s "$API/students/search?term=a" -H "$(H $AB)" | jq "[.[]|select(.mosqueId!=\"$MB\")]|length")" 0
check "admin B unassigned hides A's" "$(curl -s "$API/students/unassigned" -H "$(H $AB)" | jq "[.[]|select(.id==\"$UNA\")]|length")" 0
check "admin A unassigned shows own" "$(curl -s "$API/students/unassigned" -H "$(H $AA)" | jq "[.[]|select(.id==\"$UNA\")]|length")" 1
check "admin B by-circle on A's circle is 404" "$(code "$API/students/by-circle/$CA" -H "$(H $AB)")" 404
check "admin B cannot add a student to A's circle" "$(code -X POST $API/students -H "$(H $AB)" -H "$J" -d "{\"name\":\"x\",\"circleId\":\"$CA\"}")" 404
check "admin B cannot bulk-add to A's circle" "$(code -X POST $API/students/bulk -H "$(H $AB)" -H "$J" -d "{\"circleId\":\"$CA\",\"students\":[{\"name\":\"xx\"}]}")" 404
check "admin B adds a student to own circle" "$(code -X POST $API/students -H "$(H $AB)" -H "$J" -d "{\"name\":\"New B student\",\"circleId\":\"$CB\"}")" 201

# --- Circles ---
check "admin B cannot read A's circle" "$(code $API/circles/$CA -H "$(H $AB)")" 404
check "student cannot read a circle" "$(code $API/circles/$CA -H "$(H $SA)")" 403
check "admin B cannot edit A's circle" "$(code -X PATCH $API/circles/$CA -H "$(H $AB)" -H "$J" -d '{"name":"hacked"}')" 404
check "admin B cannot delete A's circle" "$(code -X DELETE $API/circles/$CA -H "$(H $AB)")" 404
check "A's circle and students unchanged" "$($PSQL "select (c.deleted_at is null)||'|'||count(s.id) from circle c left join student s on s.circle_id=c.id where c.id='$CA' group by c.id")" "true|$($PSQL "select count(*) from student where circle_id='$CA'")"
check "admin B cannot give a circle to A's teacher" "$(code -X POST $API/circles -H "$(H $AB)" -H "$J" -d "{\"name\":\"x\",\"gender\":\"MALE\",\"teacherId\":\"$TCH\"}")" 404
check "admin B circle list hides A's" "$(curl -s $API/circles -H "$(H $AB)" | jq "[.[]|select(.mosqueId!=\"$MB\")]|length")" 0

# --- Sessions ---
check "admin B cannot read A's today session" "$(code "$API/sessions/today?circleId=$CA" -H "$(H $AB)")" 404
check "admin B cannot start A's session" "$(code -X POST "$API/sessions/today?circleId=$CA" -H "$(H $AB)")" 404
check "the today session lists each student with the username their card carries, never a password" "$(curl -s -X POST "$API/sessions/today?circleId=$CA" -H "$(H $TA)" | jq -c '[([.attendances[].student.username]|map(select(. != null))|length > 0), ([.attendances[].student|has("passwordHash")]|any)]')" "[true,false]"
check "admin B cannot read A's history" "$(code "$API/sessions/history?circleId=$CA" -H "$(H $AB)")" 404
NC=$(curl -s -X POST $API/circles -H "$(H $AA)" -H "$J" -d "{\"name\":\"Race circle\",\"gender\":\"MALE\",\"teacherId\":\"$TCH\"}" | jq -r .id)
check "a new session comes back with its circle" "$(curl -s -X POST "$API/sessions/today?circleId=$NC" -H "$(H $AA)" | jq -r .circle.name)" "Race circle"
$PSQL "update session set deleted_at=now() where circle_id='$NC'" >/dev/null
seq 10 | xargs -P 10 -I{} curl -s -o /dev/null -X POST "$API/sessions/today?circleId=$NC" -H "$(H $AA)"
check "ten screens starting a new circle's day make one session" "$($PSQL "select count(*) from session where circle_id='$NC' and deleted_at is null")" 1
check "starting the day again still returns the circle" "$(curl -s -X POST "$API/sessions/today?circleId=$NC" -H "$(H $AA)" | jq -r .circle.name)" "Race circle"
# A removed student keeps their row but must not break the register screen
RS=$(curl -s -X POST $API/students -H "$(H $AA)" -H "$J" -d "{\"name\":\"Removed today\",\"circleId\":\"$NC\",\"phone\":\"0999000111\"}" | jq -r .id)
NSID=$(curl -s -X POST "$API/sessions/today?circleId=$NC" -H "$(H $AA)" | jq -r .id)
check "a new student gets a row on today's register" "$($PSQL "select count(*) from attendance where session_id='$NSID' and student_id='$RS'")" 1
curl -s -o /dev/null -X DELETE $API/students/$RS -H "$(H $AA)"
check "saving attendance after removing a student answers with no empty student" "$(curl -s -X PATCH $API/sessions/$NSID/attendance -H "$(H $AA)" -H "$J" -d "{\"updates\":[{\"studentId\":\"$RS\",\"status\":\"ABSENT\"}]}" | jq '[.attendances[]|select(.student==null)]|length')" 0
check "the removed student's row stays saved" "$($PSQL "select count(*) from attendance where session_id='$NSID' and student_id='$RS'")" 1
DC=$(curl -s -X POST $API/circles -H "$(H $AA)" -H "$J" -d "{\"name\":\"Removed circle\",\"gender\":\"MALE\",\"teacherId\":\"$TCH\"}" | jq -r .id)
curl -s -o /dev/null -X DELETE $API/circles/$DC -H "$(H $AA)"
check "a removed circle's list still opens, empty" "$(curl -s "$API/students/by-circle/$DC" -H "$(H $AA)" | jq -r 'length')" 0
check "admin B still gets 404 for A's removed circle" "$(code "$API/students/by-circle/$DC" -H "$(H $AB)")" 404
check "a removed student's point history still opens" "$(code $API/points/history/$RS -H "$(H $AA)")" 200
check "a removed student's recitations still open" "$(code $API/progress/students/$RS/recitations -H "$(H $AA)")" 200
check "admin B still gets 404 for A's removed student" "$(code $API/points/history/$RS -H "$(H $AB)")" 404
check "opening a removed student's mushaf state adds no row" "$(code $API/mushaf/state/$RS -H "$(H $AA)")_$($PSQL "select count(*) from student_mushaf_state where student_id='$RS'")" 404_0
SID=$(curl -s -X POST "$API/sessions/today?circleId=$CA" -H "$(H $TA)" | jq -r .id)
check "teacher A starts own session" "$([ -n "$SID" ] && [ "$SID" != null ] && echo ok)" ok
check "admin B cannot read A's session" "$(code $API/sessions/$SID -H "$(H $AB)")" 404
check "admin B cannot mark A's attendance" "$(code -X PATCH $API/sessions/$SID/attendance -H "$(H $AB)" -H "$J" -d "{\"updates\":[{\"studentId\":\"$STA\",\"status\":\"ABSENT\"}]}")" 404
check "admin B cannot close A's session" "$(code -X PATCH $API/sessions/$SID/close -H "$(H $AB)" -H "$J" -d '{"confirmed":[]}')" 404
check "teacher A marks own attendance" "$(code -X PATCH $API/sessions/$SID/attendance -H "$(H $TA)" -H "$J" -d "{\"updates\":[{\"studentId\":\"$STA\",\"status\":\"LATE\"}]}")" 200
check "saving a changed row marks it saved by the teacher" "$($PSQL "select recorded_at is not null from attendance where session_id='$SID' and student_id='$STA'")" t
FIRST=$($PSQL "select recorded_at from attendance where session_id='$SID' and student_id='$STA'")
check "a later correction keeps the time the row was first saved" "$(code -X PATCH $API/sessions/$SID/attendance -H "$(H $TA)" -H "$J" -d "{\"updates\":[{\"studentId\":\"$STA\",\"status\":\"PRESENT\"}]}")|$($PSQL "select recorded_at = '$FIRST' from attendance where session_id='$SID' and student_id='$STA'")" "200|t"
check "a save on the register's day remembers when the teacher saved it" "$($PSQL "select day_saved_at is not null from session where id='$SID'")" t
DSA=$($PSQL "select day_saved_at from session where id='$SID'")
check "an admin's correction doesn't move when the teacher saved it" "$(code -X PATCH $API/sessions/$SID/attendance -H "$(H $AA)" -H "$J" -d "{\"updates\":[{\"studentId\":\"$STA\",\"status\":\"LATE\"}]}")|$($PSQL "select day_saved_at = '$DSA' from session where id='$SID'")" "200|t"
check "a teacher's save that matches no row of the register doesn't move it either" "$(code -X PATCH $API/sessions/$SID/attendance -H "$(H $TA)" -H "$J" -d '{"updates":[],"confirmed":["00000000-0000-4000-a000-0000000000ff"]}')|$($PSQL "select day_saved_at = '$DSA' from session where id='$SID'")" "200|t"
$PSQL "update attendance set status='LATE' where session_id='$SID' and student_id='$STA'" >/dev/null
# Everyone came: the teacher confirms the rows on their screen as they stand, and only those
CONF=$($PSQL "select student_id from attendance where session_id='$SID' and deleted_at is null and recorded_at is null limit 1")
check "confirming a row saves it as it stands, and only it" "$(code -X PATCH $API/sessions/$SID/attendance -H "$(H $AA)" -H "$J" -d "{\"updates\":[],\"confirmed\":[\"$CONF\"]}")|$($PSQL "select count(*) filter (where recorded_at is not null) from attendance where session_id='$SID' and student_id='$CONF'")|$($PSQL "select count(*) filter (where recorded_at is not null and student_id not in ('$CONF','$STA')) from attendance where session_id='$SID'")" "200|1|0"
SAME=$($PSQL "select student_id||'|'||status from attendance where session_id='$SID' and deleted_at is null and recorded_at is null limit 1")
check "marking a row with the status it already had counts as saving it" "$(code -X PATCH $API/sessions/$SID/attendance -H "$(H $TA)" -H "$J" -d "{\"updates\":[{\"studentId\":\"${SAME%%|*}\",\"status\":\"${SAME##*|}\"}]}")|$($PSQL "select recorded_at is null from attendance where session_id='$SID' and student_id='${SAME%%|*}'")" "200|f"
# Attendance and its points are saved together, once, even when two screens save at once
P1=$($PSQL "select total_points from student where id='$STA'")
for i in 1 2; do curl -s -o /dev/null -w '%{http_code}\n' -X PATCH $API/sessions/$SID/attendance -H "$(H $TA)" -H "$J" -d "{\"updates\":[{\"studentId\":\"$STA\",\"status\":\"ABSENT\"}]}" & done > $TMP/att_codes; wait
check "two attendance saves at once both answer" "$(sort $TMP/att_codes | tr '\n' ' ')" "200 200 "
check "late points taken back once" "$($PSQL "select total_points from student where id='$STA'")" "$((P1-2))"
check "one correction recorded" "$($PSQL "select count(*) from point_transaction where student_id='$STA' and session_id='$SID' and amount<0 and reason like '%to ABSENT'")" 1
SNEW=e7777777-7777-4777-a777-777777777777
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$SNEW','New A','$CA','$MA')" >/dev/null
for i in 1 2; do curl -s -o /dev/null -w '%{http_code}\n' "$API/sessions/today?circleId=$CA" -H "$(H $TA)" & done > $TMP/sync_codes; wait
check "two screens open the session at once" "$(sort $TMP/sync_codes | tr '\n' ' ')" "200 200 "
check "new student gets one attendance row and one on-time award" "$($PSQL "select (select count(*) from attendance where student_id='$SNEW')||'|'||(select count(*) from point_transaction where student_id='$SNEW')||'|'||total_points from student where id='$SNEW'")" "1|1|5"
$PSQL "delete from point_transaction where student_id='$SNEW'; delete from attendance where student_id='$SNEW'; delete from student where id='$SNEW'" >/dev/null

# --- Exams ---
check "admin B cannot examine A's student" "$(code -X POST $API/exams -H "$(H $AB)" -H "$J" -d "{\"studentId\":\"$STA\",\"juzNumber\":30}")" 404
EXID=$(curl -s -X POST $API/exams -H "$(H $EXA)" -H "$J" -d "{\"studentId\":\"$STA\",\"juzNumber\":30}" | jq -r .id)
check "examiner A creates exam -> mosque A" "$($PSQL "select mosque_id from exam where id='$EXID'")" "$MA"
check "admin B exam list hides A's" "$(curl -s $API/exams -H "$(H $AB)" | jq "[.[]|select(.id==\"$EXID\")]|length")" 0
check "admin B cannot read A's exam" "$(code $API/exams/$EXID -H "$(H $AB)")" 404
check "an unscored exam the lab asks to use again is reused for another part" "$(curl -s -X POST $API/exams -H "$(H $EXA)" -H "$J" -d "{\"studentId\":\"$STA\",\"juzNumber\":29,\"reuseExamId\":\"$EXID\"}" | jq -r '"\(.id)|\(.juzNumber)"')|$($PSQL "select count(*) from exam where student_id='$STA' and status='PENDING'")" "$EXID|29|1"
check "another mosque's examiner can't take it over: a new exam is made instead" "$(code -X POST $API/exams -H "$(H $AB)" -H "$J" -d "{\"studentId\":\"$STA\",\"juzNumber\":29,\"reuseExamId\":\"$EXID\"}")|$($PSQL "select juz_number from exam where id='$EXID'")" "404|29"
curl -s -o /dev/null -X POST $API/exams -H "$(H $EXA)" -H "$J" -d "{\"studentId\":\"$STA\",\"juzNumber\":30,\"reuseExamId\":\"$EXID\"}"
check "admin B cannot submit A's exam" "$(code -X POST $API/exams/$EXID/submit -H "$(H $AB)" -H "$J" -d '{"questions":[{"type":"CURRENT_PART","juzNumber":30}]}')" 404
check "admin B cannot read A's exam card" "$(code $API/exams/student/$STA/card -H "$(H $AB)")" 404
check "admin B student exams for A's student is 404" "$(code $API/exams/student/$STA -H "$(H $AB)")" 404
check "teacher A reads own student's exams" "$(code $API/exams/student/$STA -H "$(H $TA)")" 200
check "teacher A reads own student's exam card" "$(code $API/exams/student/$STA/card -H "$(H $TA)")" 200
check "teacher2 cannot read teacher A's student's exams" "$(code $API/exams/student/$STA -H "$(H $T2)")" 403
check "teacher2 cannot read teacher A's student's exam card" "$(code $API/exams/student/$STA/card -H "$(H $T2)")" 403
check "examiner reads any student's exams" "$(code $API/exams/student/$STA -H "$(H $EXA)")" 200
check "teacher A reads own student's exam" "$(code $API/exams/$EXID -H "$(H $TA)")" 200
check "teacher2 cannot read teacher A's student's exam" "$(code $API/exams/$EXID -H "$(H $T2)")" 403
check "teacher2's exam list leaves out teacher A's student" "$(curl -s "$API/exams?studentId=$STA" -H "$(H $T2)" | jq length)" 0
check "admin A's exam list for the student matches the student's exams" "$(curl -s "$API/exams?studentId=$STA" -H "$(H $AA)" | jq length)" "$(curl -s $API/exams/student/$STA -H "$(H $AA)" | jq length)"
check "admin B exam search by A's student id is empty" "$(curl -s "$API/exams/search?q=$STA" -H "$(H $AB)" | jq length)" 0
# --- The exam lab: the server scores by the mosque's rules ---
check "staff read the mosque's exam rules, with the defaults" "$(curl -s $API/mosques/my-mosque/exam-rules -H "$(H $EXA)" | jq -r '"\(.deductions.MEMORIZATION)|\(.deductions.TAJWEED)|\(.partPassScore)|\(.examPassScore)|\(.cumulativeEnabled)"')" "1|0.5|75|70|true"
RULES='{"deductions":{"MEMORIZATION":1,"TASHKEEL":1,"TAJWEED":0.5},"partPassScore":80,"examPassScore":70,"cumulativeEnabled":true}'
check "the admin sets the rules; a teacher can't; mosque B keeps its own" "$(code -X PUT $API/mosques/my-mosque/exam-rules -H "$(H $AA)" -H "$J" -d "$RULES")|$(code -X PUT $API/mosques/my-mosque/exam-rules -H "$(H $TA)" -H "$J" -d "$RULES")|$(curl -s $API/mosques/my-mosque/exam-rules -H "$(H $AB)" | jq .partPassScore)" "200|403|75"
check "a score sent by the browser is refused" "$(code -X POST $API/exams/$EXID/submit -H "$(H $EXA)" -H "$J" -d '{"questions":[{"type":"CURRENT_PART","juzNumber":30}],"finalScore":100}')" 400
check "questions must fit the exam: from the tested part, pages inside the juz" "$(code -X POST $API/exams/$EXID/submit -H "$(H $EXA)" -H "$J" -d '{"questions":[{"type":"CURRENT_PART","juzNumber":29}]}')|$(code -X POST $API/exams/$EXID/submit -H "$(H $EXA)" -H "$J" -d '{"questions":[{"type":"CURRENT_PART","juzNumber":30,"fromPage":570,"toPage":583}]}')" "400|400"
W1='{"wordLocation":"78:1:1","pageNumber":582,"surahNumber":78,"ayahNumber":1,"wordPosition":1,"mistakeType":"MEMORIZATION"}'
W2='{"wordLocation":"78:2:1","pageNumber":582,"surahNumber":78,"ayahNumber":2,"wordPosition":1,"mistakeType":"MEMORIZATION"}'
W3='{"wordLocation":"78:31:1","pageNumber":583,"surahNumber":78,"ayahNumber":31,"wordPosition":1,"mistakeType":"TAJWEED"}'
EXAM="{\"questions\":[{\"type\":\"CURRENT_PART\",\"juzNumber\":30,\"fromPage\":582,\"toPage\":583,\"words\":[$W1,$W2,$W3]},{\"type\":\"CUMULATIVE\",\"juzNumber\":29,\"mistakes\":{\"MEMORIZATION\":4}}],\"notes\":\"e2e\"}"
DONE=$(curl -s -X POST $API/exams/$EXID/submit -H "$(H $EXA)" -H "$J" -d "$EXAM")
check "the server scores the exam: words counted by type, each part out of 100" "$(echo "$DONE" | jq -r '"\(.currentPartScore)|\(.cumulativeScore)|\(.finalScore)|\(.passed)|\(.testedParts|join(","))"')" "97.5|96|96.8|true|29,30"
check "the words marked stay with the exam, and the tested pages update their stability" "$($PSQL "select count(*) from recitation_mistake where exam_id='$EXID'")|$($PSQL "select count(*) from page_memory where student_id='$STA' and page in (582,583) and updated_at > now() - interval '1 minute'")" "3|2"
EXM=$($PSQL "select id from recitation_mistake where exam_id='$EXID' limit 1")
check "a mistake marked in an exam can't be deleted from the mushaf, and the exam can't be sent twice" "$(code -X DELETE $API/mushaf/mistakes/$EXM -H "$(H $TA)")|$(code -X POST $API/exams/$EXID/submit -H "$(H $EXA)" -H "$J" -d "$EXAM")" "400|409"
HINTS=$(curl -s "$API/exams/student/$STA/hints?juz=30" -H "$(H $EXA)")
check "the examiner gets the juz's weakest pages and where the student stumbles" "$(echo "$HINTS" | jq -r '"\(.weakest|length > 0)|\([.stumbles[].page]|index(582) != null)"')" "true|true"
check "hints: another mosque 404, another circle's teacher 403, a supervisor 200, a bad juz 400" "$(code "$API/exams/student/$STA/hints?juz=30" -H "$(H $AB)")|$(code "$API/exams/student/$STA/hints?juz=30" -H "$(H $T2)")|$(code "$API/exams/student/$STA/hints?juz=30" -H "$(H "$(login supervisor@halaqat.test)")")|$(code "$API/exams/student/$STA/hints?juz=31" -H "$(H $EXA)")" "404|403|200|400"
curl -s -o /dev/null -X PUT $API/mosques/my-mosque/exam-rules -H "$(H $AA)" -H "$J" -d '{"deductions":{"MEMORIZATION":1,"TASHKEEL":1,"TAJWEED":0.5},"partPassScore":75,"examPassScore":70,"cumulativeEnabled":false}'
EXID2=$(curl -s -X POST $API/exams -H "$(H $EXA)" -H "$J" -d "{\"studentId\":\"$STA\",\"juzNumber\":30}" | jq -r .id)
check "with earlier parts switched off, a cumulative question is refused" "$(code -X POST $API/exams/$EXID2/submit -H "$(H $EXA)" -H "$J" -d '{"questions":[{"type":"CURRENT_PART","juzNumber":30},{"type":"CUMULATIVE","juzNumber":29}]}')" 400
curl -s -o /dev/null -X PUT $API/mosques/my-mosque/exam-rules -H "$(H $AA)" -H "$J" -d '{"deductions":{"MEMORIZATION":1,"TASHKEEL":1,"TAJWEED":0.5},"partPassScore":75,"examPassScore":70,"cumulativeEnabled":true}'

# --- Progress (recitations) ---
REC="{\"studentId\":\"$STA\",\"sessionId\":\"$SID\",\"pageNumber\":1,\"type\":\"NEW_LESSON\",\"quality\":\"GOOD\"}"
check "admin B cannot record for A's student" "$(code -X POST $API/progress/recitations -H "$(H $AB)" -H "$J" -d "$REC")" 404
check "admin B cannot use A's session for own student" "$(code -X POST $API/progress/recitations -H "$(H $AB)" -H "$J" -d "{\"studentId\":\"$STB\",\"sessionId\":\"$SID\",\"pageNumber\":1,\"type\":\"NEW_LESSON\",\"quality\":\"GOOD\"}")" 404
check "admin B cannot bulk-record for A's student" "$(code -X POST $API/progress/recitations/bulk -H "$(H $AB)" -H "$J" -d "{\"studentId\":\"$STA\",\"sessionId\":\"$SID\",\"details\":[{\"pageNumber\":2,\"type\":\"NEW_LESSON\",\"quality\":\"GOOD\"}]}")" 404
RID=$(curl -s -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "$REC" | jq -r .id)
check "teacher A records own student" "$($PSQL "select mosque_id from recitation where id='$RID'")" "$MA"
check "starting the day again returns the day's recitations and points" "$(curl -s -X POST "$API/sessions/today?circleId=$CA" -H "$(H $TA)" | jq -r '(.recitations|length|tostring)+"|"+(.pointTransactions|length|tostring)')" "$($PSQL "select (select count(*) from recitation where session_id='$SID' and deleted_at is null)||'|'||(select count(*) from point_transaction where session_id='$SID' and deleted_at is null)")"
check "admin B cannot read A's recitation" "$(code $API/progress/recitations/$RID -H "$(H $AB)")" 404
check "admin B student recitations for A's student is 404" "$(code $API/progress/students/$STA/recitations -H "$(H $AB)")" 404
check "admin B session recitations for A's session is 404" "$(code $API/progress/sessions/$SID/recitations -H "$(H $AB)")" 404
check "admin B total pages for A's student is 404" "$(code $API/progress/students/$STA/total-pages -H "$(H $AB)")" 404
check "admin A reads own session's recitations" "$(code $API/progress/sessions/$SID/recitations -H "$(H $AA)")" 200
check "admin A reads own student's recitations" "$(code $API/progress/students/$STA/recitations -H "$(H $AA)")" 200

# --- Same mosque: teacher ownership and session/student match ---
T2=$(login teacher2@halaqat.test)
OTH=f6666666-6666-4666-a666-666666666666   # student in teacher2's circle
check "teacher2 cannot record in teacher A's session" "$(code -X POST $API/progress/recitations -H "$(H $T2)" -H "$J" -d "$REC")" 403
check "teacher2 cannot award points in teacher A's session" "$(code -X POST $API/points/manual -H "$(H $T2)" -H "$J" -d "{\"studentId\":\"$STA\",\"amount\":1,\"reason\":\"x\",\"sessionId\":\"$SID\"}")" 403
check "teacher A cannot record a student from another circle" "$(code -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$OTH\",\"sessionId\":\"$SID\",\"pageNumber\":3,\"type\":\"NEW_LESSON\",\"quality\":\"GOOD\"}")" 400
check "admin A cannot attach another circle's student to the session" "$(code -X POST $API/points/manual -H "$(H $AA)" -H "$J" -d "{\"studentId\":\"$OTH\",\"amount\":1,\"reason\":\"x\",\"sessionId\":\"$SID\"}")" 400
# A teacher reads history only for their own circles; a supervisor reads all
SUP=$(login supervisor@halaqat.test)
check "supervisor logs in" "$([ -n "$SUP" ] && [ "$SUP" != null ] && echo ok)" ok
check "a supervisor opens any student's profile in the mosque, not another mosque's" "$(code $API/students/$STA/profile -H "$(H $SUP)")|$(code $API/students/$STB/profile -H "$(H $SUP)")" "200|404"
check "teacher A reads own student's recitations" "$(code $API/progress/students/$STA/recitations -H "$(H $TA)")" 200
check "teacher A reads own student's point history" "$(code $API/points/history/$STA -H "$(H $TA)")" 200
check "teacher2 cannot read teacher A's student's recitations" "$(code $API/progress/students/$STA/recitations -H "$(H $T2)")" 403
check "teacher2 cannot read teacher A's student's point history" "$(code $API/points/history/$STA -H "$(H $T2)")" 403
check "teacher2 cannot read teacher A's student's total pages" "$(code $API/progress/students/$STA/total-pages -H "$(H $T2)")" 403
check "teacher2 cannot read teacher A's session recitations" "$(code $API/progress/sessions/$SID/recitations -H "$(H $T2)")" 403
MV=$(curl -s -X POST $API/students -H "$(H $AA)" -H "$J" -d "{\"name\":\"Moves circle\",\"circleId\":\"$CA\",\"phone\":\"0999000222\"}" | jq -r .id)
$PSQL "update student set circle_id=(select circle_id from student where id='$OTH') where id='$MV'" >/dev/null
check "a moved student's records go with them: the old teacher gets 403" "$(code $API/progress/students/$MV/recitations -H "$(H $TA)")" 403
check "the new teacher reads the moved student" "$(code $API/progress/students/$MV/recitations -H "$(H $T2)")" 200
check "teacher A's exam list answers without a student filter" "$(code $API/exams -H "$(H $TA)")" 200
check "exam list refuses a juz outside 1-30" "$(code "$API/exams?juzNumber=31" -H "$(H $AA)")" 400
check "exam list refuses a student id that isn't a uuid" "$(code "$API/exams?studentId=abc" -H "$(H $AA)")" 400
check "exam list filters by juz" "$(curl -s "$API/exams?studentId=$STA&juzNumber=30" -H "$(H $AA)" | jq '[.[]|select(.juzNumber!=30)]|length')" 0
check "supervisor reads any circle's student recitations" "$(code $API/progress/students/$STA/recitations -H "$(H $SUP)")" 200
check "supervisor reads any circle's session recitations" "$(code $API/progress/sessions/$SID/recitations -H "$(H $SUP)")" 200
check "supervisor reads any circle's point history" "$(code $API/points/history/$STA -H "$(H $SUP)")" 200
check "supervisor reads any circle's total pages" "$(code $API/progress/students/$STA/total-pages -H "$(H $SUP)")" 200
check "teacher A reads own student's total pages" "$(code $API/progress/students/$STA/total-pages -H "$(H $TA)")" 200
check "teacher A reads own session's recitations" "$(code $API/progress/sessions/$SID/recitations -H "$(H $TA)")" 200
check "teacher A reads own recitation" "$(code $API/progress/recitations/$RID -H "$(H $TA)")" 200
check "teacher A reads own student's total points" "$(code $API/points/total/$STA -H "$(H $TA)")" 200
check "teacher2 cannot read teacher A's recitation" "$(code $API/progress/recitations/$RID -H "$(H $T2)")" 403
check "teacher2 cannot read teacher A's student's total points" "$(code $API/points/total/$STA -H "$(H $T2)")" 403
check "a bad history limit still answers" "$(code "$API/points/history/$STA?limit=abc" -H "$(H $TA)")" 200
check "a huge history limit still answers a list" "$(curl -s "$API/points/history/$STA?limit=1000000" -H "$(H $TA)" | jq 'type == "array" and length <= 200')" true

# --- Points ---
check "admin B cannot give manual points to A's student" "$(code -X POST $API/points/manual -H "$(H $AB)" -H "$J" -d "{\"studentId\":\"$STA\",\"amount\":1,\"reason\":\"x\",\"sessionId\":\"$SID\"}")" 404
check "admin B point history for A's student is 404" "$(code $API/points/history/$STA -H "$(H $AB)")" 404
check "admin A reads own student's point history" "$(code $API/points/history/$STA -H "$(H $AA)")" 200
check "admin B cannot read A's student total" "$(code $API/points/total/$STA -H "$(H $AB)")" 404
check "admin with no mosque cannot list point rules" "$(code $API/points/rules -H "$(H $AN)")" 403
check "teacher A gives manual points to own student" "$(code -X POST $API/points/manual -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STA\",\"amount\":1,\"reason\":\"good\",\"sessionId\":\"$SID\"}")" 201

# Weekly manual-points limit holds under parallel requests
$PSQL "update mosque set manual_point_limit=10 where id='$MA'; delete from point_transaction where awarded_by_id='$TCH' and source_type='MANUAL_REWARD'" >/dev/null
for i in 1 2 3 4 5; do curl -s -o /dev/null -w '%{http_code}\n' -X POST $API/points/manual -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STA\",\"amount\":3,\"reason\":\"p$i\",\"sessionId\":\"$SID\"}" & done > $TMP/budget_codes; wait
check "parallel awards: 3 of 5 fit in the limit of 10" "$(grep -c 201 $TMP/budget_codes)" 3
check "weekly usage stays within limit" "$($PSQL "select coalesce(sum(amount),0) from point_transaction where awarded_by_id='$TCH' and source_type='MANUAL_REWARD'")" 9
XPB=$($PSQL "select total_xp from student where id='$STA'")
curl -s -o /dev/null -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STA\",\"sessionId\":\"$SID\",\"pageNumber\":5,\"type\":\"NEW_LESSON\",\"quality\":\"EXCELLENT\"}"
check "recitation still adds XP" "$([ "$($PSQL "select total_xp from student where id='$STA'")" -gt "$XPB" ] && echo ok)" ok

# --- Mushaf ---
MK="{\"studentId\":\"$STA\",\"recitationId\":\"$RID\",\"mistakes\":[{\"wordLocation\":\"1:1:1\",\"pageNumber\":1,\"surahNumber\":1,\"ayahNumber\":1,\"wordPosition\":1,\"mistakeType\":\"MEMORIZATION\"}]}"
check "admin B cannot add mistakes to A's recitation" "$(code -X POST $API/mushaf/mistakes/bulk -H "$(H $AB)" -H "$J" -d "$MK")" 404
MKID=$(curl -s -X POST $API/mushaf/mistakes/bulk -H "$(H $TA)" -H "$J" -d "$MK" | jq -r '.mistakes[0].id')
check "teacher A adds a mistake" "$($PSQL "select mosque_id from recitation_mistake where id='$MKID'")" "$MA"
check "admin B cannot read A's student mistakes" "$(code $API/mushaf/mistakes/$STA -H "$(H $AB)")" 404
check "student B cannot read A's student mistakes" "$(code $API/mushaf/mistakes/$STA -H "$(H $SB)")" 403
check "student A reads own mistakes" "$(code $API/mushaf/mistakes/$STA -H "$(H $SA)")" 200
check "student B cannot read A's page history" "$(code "$API/mushaf/history/$STA?pageNumber=1" -H "$(H $SB)")" 403
check "admin B cannot read A's mushaf state" "$(code $API/mushaf/state/$STA -H "$(H $AB)")" 404
check "admin B cannot move A's mushaf page" "$(code -X PATCH $API/mushaf/state/$STA -H "$(H $AB)" -H "$J" -d '{"pageNumber":5}')" 404
check "teacher A reads own student's mushaf state" "$(code $API/mushaf/state/$STA -H "$(H $TA)")" 200
check "teacher A reads own student's mistakes" "$(code $API/mushaf/mistakes/$STA -H "$(H $TA)")" 200
check "teacher2 cannot read teacher A's student's mushaf state" "$(code $API/mushaf/state/$STA -H "$(H $T2)")" 403
check "teacher2 cannot move teacher A's student's mushaf page" "$(code -X PATCH $API/mushaf/state/$STA -H "$(H $T2)" -H "$J" -d '{"pageNumber":5}')" 403
check "teacher2 cannot read teacher A's student's mistakes" "$(code $API/mushaf/mistakes/$STA -H "$(H $T2)")" 403
check "teacher2 cannot read teacher A's student's page history" "$(code "$API/mushaf/history/$STA?pageNumber=1" -H "$(H $T2)")" 403
check "teacher2 cannot add mistakes for teacher A's student" "$(code -X POST $API/mushaf/mistakes/bulk -H "$(H $T2)" -H "$J" -d "$MK")" 403
check "teacher2 cannot delete teacher A's student's mistake" "$(code -X DELETE $API/mushaf/mistakes/$MKID -H "$(H $T2)")" 403
check "admin B cannot delete A's mistake" "$(code -X DELETE $API/mushaf/mistakes/$MKID -H "$(H $AB)")" 404
check "A's mistake still there" "$($PSQL "select deleted_at is null from recitation_mistake where id='$MKID'")" t

# --- The daily challenge is gone (ADR 0002); its history tables stay ---
check "daily challenge routes are gone" "$(code $API/daily-challenge/circles -H "$(H $AA)")|$(code -X POST $API/daily-challenge/submit -H "$(H $AA)" -H "$J" -d '{}')" "404|404"
# Shields aren't sold any more: rest days come from the teacher
check "a mosque can't put a shield in its store" "$(code -X POST $API/gamification/admin/store-items -H "$(H $AA)" -H "$J" -d '{"name":"Shield","nameAr":"درع","type":"STREAK_SHIELD","xpCost":10,"rewardValue":"1","icon":"🛡️"}')" 400
ITK=$($PSQL "insert into store_item(mosque_id,name,name_ar,type,xp_cost,reward_value,icon) values ('$MA','Live item','غرض','REAL_WORLD',10,'pen','✏️') returning id" | head -1)
check "an item can't be changed into a shield, and stays as it was" "$(code -X PUT $API/gamification/admin/store-items/$ITK -H "$(H $AA)" -H "$J" -d '{"type":"STREAK_SHIELD","rewardValue":"1"}')|$($PSQL "select type from store_item where id='$ITK'")" "400|REAL_WORLD"
$PSQL "update store_item set deleted_at=now() where id='$ITK'" >/dev/null
# A shield row left over (restored backup, hand insert) is never listed or sold
ITSH=$($PSQL "insert into store_item(mosque_id,name,name_ar,type,xp_cost,reward_value,icon,is_active) values ('$MA','Old shield','درع قديم','STREAK_SHIELD',10,'1','🛡️',true) returning id" | head -1)
XPSH=$($PSQL "select total_xp from student where id='$STA'")
check "a left-over shield isn't in the student's store" "$(curl -s $API/student-portal/store -H "$(H $SA)" | jq "[.[]|select(.id==\"$ITSH\")]|length")" 0
check "a left-over shield can't be bought, and no XP is taken" "$(code -X POST $API/student-portal/store/$ITSH/purchase -H "$(H $SA)")|$($PSQL "select total_xp from student where id='$STA'")" "400|$XPSH"
$PSQL "update store_item set deleted_at=now() where id='$ITSH'" >/dev/null
check "the student's profile and dashboard have no streak" "$(curl -s $API/auth/profile -H "$(H $SA)" | jq '.user | has("currentStreak")')|$(curl -s $API/student-portal/dashboard -H "$(H $SA)" | jq 'has("currentStreak")')" "false|false"
# No XP for only opening the app (reference study): the daily login bonus is gone
check "there is no daily login bonus" "$(code -X POST $API/student-portal/claim-login-bonus -H "$(H $SA)")" 404

# --- A recitation, its points and its XP are saved together ---
AS="{\"studentId\":\"$STA\",\"sessionId\":\"$SID\",\"pages\":[{\"pageNumber\":10,\"quality\":\"EXCELLENT\",\"type\":\"NEW_LESSON\",\"mistakes\":[{\"wordLocation\":\"2:5:1\",\"surahNumber\":2,\"ayahNumber\":5,\"wordPosition\":1,\"mistakeType\":\"TAJWEED\"}]},{\"pageNumber\":11,\"quality\":\"GOOD\",\"type\":\"NEW_LESSON\"}]}"
XP0=$($PSQL "select total_xp from student where id='$STA'")
check "assessment saves both pages" "$(curl -s -X POST $API/progress/recitations/assess -H "$(H $TA)" -H "$J" -d "$AS" | jq .pageCount)" 2
check "assessment saves the page's mistake" "$($PSQL "select r.mistakes_count||'|'||count(m.id) from recitation r left join recitation_mistake m on m.recitation_id=r.id where r.session_id='$SID' and r.page_number=10 group by r.id")" "1|1"
check "assessment adds the pages' XP" "$($PSQL "select total_xp - $XP0 = (select sum(xp_awarded) from recitation where session_id='$SID' and page_number in (10,11)) from student where id='$STA'")" t
# --- Weekly commitment, comebacks and rest days (ADR 0002) ---
TODAY=$($PSQL "select to_char(now() at time zone time_zone, 'YYYY-MM-DD') from mosque where id='$MA'")
day() { date -u -d "$TODAY $1 day" +%F; }
WSTART=$(date -u -d "$TODAY -$(( ( $(date -u -d "$TODAY" +%u) + 1 ) % 7 )) day" +%F)
STW=00000000-0000-4000-a000-0000000000e7
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$STW','Week Student','$CA','$MA')" >/dev/null
# Four past sessions: present, absent, excused, present -> one comeback (an excused day is no absence)
for i in 1 2 3 4; do $PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('00000000-0000-4000-b000-00000000000$i','$(day -$((40-i)))','CLOSED','$CA','$MA')" >/dev/null; done
$PSQL "insert into attendance(session_id,student_id,mosque_id,status,recorded_at) values
 ('00000000-0000-4000-b000-000000000001','$STW','$MA','PRESENT',now()), ('00000000-0000-4000-b000-000000000002','$STW','$MA','ABSENT',now()),
 ('00000000-0000-4000-b000-000000000003','$STW','$MA','EXCUSED',now()), ('00000000-0000-4000-b000-000000000004','$STW','$MA','PRESENT',now())" >/dev/null
# Today the circle meets and the student comes
$PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('00000000-0000-4000-b000-000000000005','$TODAY','OPEN','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status) values ('00000000-0000-4000-b000-000000000005','$STW','$MA','PRESENT')" >/dev/null
SW=$(slogin $STW "$AA")
W=$(curl -s $API/student-portal/week -H "$(H $SW)")
check "the week starts on Saturday and runs seven days" "$(echo "$W" | jq -r '"\(.weekStart)|\(.days|length)"')" "$WSTART|7"
check "with no plan the goal is the circle's session days, and today is kept" "$(echo "$W" | jq -r '"\(.goal>=1)|\(.done>=1)|\(.days[]|select(.date=="'"$TODAY"'")|.kept)"')" "true|true|true"
check "one comeback, an excused day is no absence" "$(echo "$W" | jq .comebacks)" 1
# Badges for real achievements: coming back after an absence earns "رجعت" (a platform badge)
BACK=99999999-9999-4999-a999-999999999999
check "the comeback earns the comeback badge, in the student's own list" "$(curl -s $API/student-portal/achievements -H "$(H $SW)" | jq -r --arg id "$BACK" '.[]|select(.id==$id)|"\(.isUnlocked)|\(.currentProgress)"')" "true|1"
check "mosque B's student, with no comeback, hasn't earned it" "$(curl -s $API/student-portal/achievements -H "$(H $SB)" | jq -r --arg id "$BACK" '.[]|select(.id==$id)|.isUnlocked')" false
check "rows nobody saved aren't marked" "$($PSQL "select count(*) from attendance where session_id='00000000-0000-4000-b000-000000000005' and recorded_at is not null")" 0
# An open register starts with everyone present: the badge waits until the teacher closes it
STC=00000000-0000-4000-a000-0000000000ea
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$STC','Back Student','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status,recorded_at) values ('00000000-0000-4000-b000-000000000004','$STC','$MA','ABSENT',now()),
 ('00000000-0000-4000-b000-000000000005','$STC','$MA','PRESENT',null)" >/dev/null
SC=$(slogin $STC "$AA")
check "a comeback on a register still open earns no badge yet" "$(curl -s $API/student-portal/achievements -H "$(H $SC)" | jq -r --arg id "$BACK" '.[]|select(.id==$id)|.isUnlocked')" false
check "teacher2 can't close teacher A's session" "$(code -X PATCH $API/sessions/00000000-0000-4000-b000-000000000005/close -H "$(H $T2)" -H "$J" -d '{"confirmed":[]}')" 403
check "mosque B's admin can't close it either (another mosque's id)" "$(code -X PATCH $API/sessions/00000000-0000-4000-b000-000000000005/close -H "$(H $AB)" -H "$J" -d '{"confirmed":[]}')" 404
check "a close must say which rows the screen showed (an empty list is fine)" "$(code -X PATCH $API/sessions/00000000-0000-4000-b000-000000000005/close -H "$(H $TA)")" 400
check "teacher A closes today's session, saving the rows the screen showed" "$(code -X PATCH $API/sessions/00000000-0000-4000-b000-000000000005/close -H "$(H $TA)" -H "$J" -d "{\"confirmed\":[\"$STC\"]}")|$($PSQL "select count(*) filter (where recorded_at is not null)||'/'||count(*) from attendance where session_id='00000000-0000-4000-b000-000000000005' and deleted_at is null")" "200|1/$($PSQL "select count(*) from attendance where session_id='00000000-0000-4000-b000-000000000005' and deleted_at is null")"
# The badge is checked after the close answers: wait for it, ten seconds at most
for i in $(seq 20); do [ "$($PSQL "select count(*) from student_achievement where student_id='$STC' and achievement_id='$BACK'")" = 1 ] && break; sleep 0.5; done
check "closing the register earns the comeback badge, with no visit to the page" "$($PSQL "select count(*) from student_achievement where student_id='$STC' and achievement_id='$BACK'")" 1
check "the platform badge has its English title" "$(curl -s $API/student-portal/achievements -H "$(H $SC)" | jq -r --arg id "$BACK" '.[]|select(.id==$id)|.titleEn')" "Back Again"
# A student who joins after the close wasn't on that register: opening it adds no row
# (a circle of its own, with today's one register closed)
CJ=00000000-0000-4000-a000-0000000000ca; STJ=00000000-0000-4000-a000-0000000000ec; SJC=00000000-0000-4000-b000-0000000000ca
$PSQL "insert into circle(id,name,mosque_id) values ('$CJ','Closed Circle','$MA');
 insert into session(id,date,status,circle_id,mosque_id) values ('$SJC','$TODAY','CLOSED','$CJ','$MA');
 insert into student(id,name,circle_id,mosque_id) values ('$STJ','Late Joiner','$CJ','$MA')" >/dev/null
check "a closed register takes no row for a student who joined after" "$(curl -s "$API/sessions/today?circleId=$CJ" -H "$(H $AA)" | jq -r '"\(.id)|\(.attendances|length)"')|$($PSQL "select count(*) from attendance where student_id='$STJ'")" "$SJC|0|0"
$PSQL "delete from student where id='$STJ'; delete from session where id='$SJC'; delete from circle where id='$CJ'" >/dev/null
# A day the teacher forgot to confirm can still be confirmed the next day
CP=00000000-0000-4000-a000-0000000000cb; SP1=00000000-0000-4000-a000-0000000000ed; SP2=00000000-0000-4000-a000-0000000000ee; SP3=00000000-0000-4000-a000-0000000000ef
SPO=00000000-0000-4000-b000-0000000000cb; SPY=00000000-0000-4000-b000-0000000000cc
$PSQL "insert into circle(id,name,mosque_id,teacher_id) select '$CP','Forgotten Circle','$MA',teacher_id from circle where id='$CA';
 insert into student(id,name,circle_id,mosque_id) values ('$SP1','Saved Student','$CP','$MA'), ('$SP2','Unsaved Student','$CP','$MA'), ('$SP3','Joined Today','$CP','$MA');
 insert into session(id,date,status,circle_id,mosque_id) values ('$SPO','$(day -5)','OPEN','$CP','$MA'), ('$SPY','$(day -1)','OPEN','$CP','$MA');
 insert into attendance(session_id,student_id,mosque_id,status,recorded_at) values ('$SPO','$SP1','$MA','PRESENT',null),
  ('$SPY','$SP1','$MA','ABSENT','$(day -1) 05:00'), ('$SPY','$SP2','$MA','PRESENT',null);
  update attendance set created_at = '$(day -1) 04:55' where session_id = '$SPY';
  update session set day_saved_at = '$(day -1) 05:00' where id = '$SPY';
  update attendance set created_at = '$(day -5) 04:55' where session_id = '$SPO';
  insert into attendance(session_id,student_id,mosque_id,status,created_at) values ('$SPY','$SP3','$MA','PRESENT','$(day -1) 06:00')" >/dev/null
check "only a teacher is asked about a forgotten day (an admin didn't take that register)" "$(code "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $AA)")" 403
check "teacher2 can't see another teacher's forgotten day" "$(code "$API/sessions/previous-unsaved?circleId=$CA" -H "$(H $T2)")" 403
T3=$(login teacher3@halaqat.test)
check "another mosque's teacher can't either (a foreign circle is a 404)" "$(code "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $T3)")" 404
check "the last register before today lists only the rows nobody saved (not a student who joined after the teacher saved it)" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)" | jq -c '[.id,(.students|length),.students[0].id,.students[0].name,.students[0].recited]')" "[\"$SPY\",1,\"$SP2\",\"Unsaved Student\",false]"
check "confirming it saves those rows and the day doesn't come back; the week's earlier forgotten day is next" "$(code -X PATCH $API/sessions/$SPY/attendance -H "$(H $TA)" -H "$J" -d "{\"updates\":[],\"confirmed\":[\"$SP2\"]}")|$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)" | jq -c '[.id,.students[0].id]')" "200|[\"$SPO\",\"$SP1\"]"
check "the days the teacher skipped are left out (junk in the list is ignored)" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP&skip=nonsense,$SPO&skip=$SPY" -H "$(H $TA)")" ""
RDP=$($PSQL "insert into circle_rest_day(circle_id,mosque_id,start_date,end_date) values ('$CP','$MA','$(day -5)','$(day -5)') returning id" | head -1)
check "a rest day isn't asked about" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)")" ""
$PSQL "delete from circle_rest_day where id='$RDP'" >/dev/null
$PSQL "update session set status='CLOSED' where id='$SPO'" >/dev/null
check "a closed register isn't asked about (its close left those rows unsaved on purpose)" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)")" ""
$PSQL "update session set status='OPEN' where id='$SPO'; update student set circle_id='$CA' where id='$SP1'" >/dev/null
check "a student moved to another circle isn't asked about" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)")" ""
$PSQL "update student set circle_id='$CP' where id='$SP1'" >/dev/null
$PSQL "update session set date='$(day -9)' where id='$SPY'; update session set date='$(day -10)' where id='$SPO';
 update attendance set created_at = '$(day -9) 04:55' where session_id='$SPY'; update attendance set created_at = '$(day -10) 04:55' where session_id='$SPO'; update attendance set recorded_at=null where session_id='$SPY'" >/dev/null
check "a register older than a week isn't asked about" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)")" ""
# A register nobody saved on its day: a row added after that day ended is a student who joined later
SP3D=00000000-0000-4000-b000-0000000000cd
$PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('$SP3D','$(day -3)','OPEN','$CP','$MA');
 insert into attendance(session_id,student_id,mosque_id,status,created_at) values ('$SP3D','$SP2','$MA','PRESENT','$(day -2) 22:00')" >/dev/null
check "a row added after the register's day isn't asked about" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)")" ""
$PSQL "update attendance set created_at='$(day -3) 22:00' where session_id='$SP3D'" >/dev/null
check "the day ends at the mosque's midnight, not UTC's (22:00 UTC is the next day in Damascus)" "$($PSQL "select time_zone from mosque where id='$MA'")|$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)")" "Asia/Damascus|"
$PSQL "update attendance set created_at='$(day -3) 04:55' where session_id='$SP3D'" >/dev/null
check "the same row added on that day is asked about" "$(curl -s "$API/sessions/previous-unsaved?circleId=$CP" -H "$(H $TA)" | jq -r .id)" "$SP3D"
$PSQL "delete from attendance where session_id='$SP3D'; delete from session where id='$SP3D'" >/dev/null
$PSQL "delete from attendance where session_id in ('$SPO','$SPY'); delete from session where id in ('$SPO','$SPY'); delete from student where id in ('$SP1','$SP2','$SP3'); delete from circle where id='$CP'" >/dev/null
$PSQL "update session set status='OPEN' where id='00000000-0000-4000-b000-000000000005';
 update attendance set recorded_at=null where session_id='00000000-0000-4000-b000-000000000005';
 delete from student_achievement where student_id='$STC'; delete from attendance where student_id='$STC'; delete from student where id='$STC'" >/dev/null
# A register of a day gone by that the teacher never worked on says nothing about who came
STU=00000000-0000-4000-a000-0000000000eb; UNT=00000000-0000-4000-b000-0000000000d1
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$STU','Untouched Student','$CA','$MA');
 insert into session(id,date,status,circle_id,mosque_id) values ('$UNT','$(day -30)','OPEN','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status,recorded_at) values ('00000000-0000-4000-b000-000000000002','$STU','$MA','ABSENT',now()),
 ('$UNT','$STU','$MA','PRESENT',null)" >/dev/null
SU=$(slogin $STU "$AA")
check "an untouched past register earns no comeback badge" "$(curl -s $API/student-portal/achievements -H "$(H $SU)" | jq -r --arg id "$BACK" '.[]|select(.id==$id)|.isUnlocked')" false
$PSQL "update attendance set recorded_at = now() where session_id='$UNT'" >/dev/null
check "once the teacher worked on that register, the comeback counts" "$(curl -s $API/student-portal/achievements -H "$(H $SU)" | jq -r --arg id "$BACK" '.[]|select(.id==$id)|.isUnlocked')" true
$PSQL "delete from student_achievement where student_id='$STU'; delete from attendance where student_id='$STU';
 delete from session where id='$UNT'; delete from student where id='$STU'" >/dev/null
# An admin's dashboard counts only their own mosque (mosque A has a session today)
ACT() { $PSQL "select count(distinct s.circle_id) from session s join mosque m on m.id=s.mosque_id where s.mosque_id='$1' and s.deleted_at is null and s.date=(now() at time zone m.time_zone)::date"; }
check "mosque B's admin overview leaves mosque A's sessions out" "$(curl -s $API/analytics/my-overview -H "$(H $AB)" | jq .data.activeCircles)" "$(ACT $MB)"
check "mosque A's admin overview counts its own circles that met today" "$(curl -s $API/analytics/my-overview -H "$(H $AA)" | jq .data.activeCircles)" "$(ACT $MA)"
# Four weeks kept out of five (a Saturday circle; one week missed) earn "أربعة أسابيع التزام": not a streak
CK=00000000-0000-4000-a000-0000000000c9; STK=00000000-0000-4000-a000-0000000000e9; FOUR=98888888-8888-4888-a888-888888888888
$PSQL "insert into circle(id,name,mosque_id) values ('$CK','Weeks Circle','$MA');
 insert into student(id,name,circle_id,mosque_id) values ('$STK','Weeks Student','$CK','$MA')" >/dev/null
for w in 5 4 3 2 1; do
  $PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('00000000-0000-4000-b000-0000000000c$w','$(date -u -d "$WSTART -$((w*7)) day" +%F)','CLOSED','$CK','$MA');
   insert into attendance(session_id,student_id,mosque_id,status,recorded_at) values ('00000000-0000-4000-b000-0000000000c$w','$STK','$MA','$([ $w = 3 ] && echo ABSENT || echo PRESENT)',now())" >/dev/null
done
SK=$(slogin $STK "$AA")
check "four kept weeks out of five earn the four-weeks badge" "$(curl -s $API/student-portal/achievements -H "$(H $SK)" | jq -r --arg id "$FOUR" '.[]|select(.id==$id)|"\(.isUnlocked)|\(.currentProgress)"')" "true|4"
check "STW, with no full week kept, hasn't earned it" "$(curl -s $API/student-portal/achievements -H "$(H $SW)" | jq -r --arg id "$FOUR" '.[]|select(.id==$id)|.isUnlocked')" false
$PSQL "delete from student_achievement where student_id='$STK'; delete from attendance where student_id='$STK';
 delete from session where circle_id='$CK'; delete from student where id='$STK'; delete from circle where id='$CK'" >/dev/null
# Rest days: the teacher of the circle declares them; nobody else outside it can
REST=$(curl -s -X POST $API/circles/$CA/rest-days -H "$(H $TA)" -H "$J" -d "{\"startDate\":\"$TODAY\",\"endDate\":\"$TODAY\",\"reason\":\"exams\"}" | jq -r .id)
check "teacher A declares a rest day for their circle" "$($PSQL "select mosque_id||'|'||reason from circle_rest_day where id='$REST'")" "$MA|exams"
W=$(curl -s $API/student-portal/week -H "$(H $SW)")
check "a rest day leaves the goal" "$(echo "$W" | jq -r '.days[]|select(.date=="'"$TODAY"'")|"\(.rest)|\(.planned)"')" "true|false"
check "teacher2 cannot declare rest days for teacher A's circle" "$(code -X POST $API/circles/$CA/rest-days -H "$(H $T2)" -H "$J" -d "{\"startDate\":\"$TODAY\",\"endDate\":\"$TODAY\"}")" 403
check "admin B cannot declare rest days for A's circle" "$(code -X POST $API/circles/$CA/rest-days -H "$(H $AB)" -H "$J" -d "{\"startDate\":\"$TODAY\",\"endDate\":\"$TODAY\"}")" 404
check "admin B cannot list A's rest days" "$(code $API/circles/$CA/rest-days -H "$(H $AB)")" 404
check "the supervisor lists A's rest days, with the mosque's today" "$(curl -s $API/circles/$CA/rest-days -H "$(H $SUP)" | jq -r "([.restDays[]|select(.id==\"$REST\")]|length|tostring) + \"|\" + .today")" "1|$TODAY"
check "a student cannot declare rest days" "$(code -X POST $API/circles/$CA/rest-days -H "$(H $SW)" -H "$J" -d "{\"startDate\":\"$TODAY\",\"endDate\":\"$TODAY\"}")" 403
check "the last day before the first is refused" "$(code -X POST $API/circles/$CA/rest-days -H "$(H $TA)" -H "$J" -d "{\"startDate\":\"$(day +2)\",\"endDate\":\"$TODAY\"}")" 400
check "more than 60 days at a time is refused" "$(code -X POST $API/circles/$CA/rest-days -H "$(H $TA)" -H "$J" -d "{\"startDate\":\"$TODAY\",\"endDate\":\"$(day +60)\"}")" 400
check "a week that has ended can't get rest days" "$(code -X POST $API/circles/$CA/rest-days -H "$(H $TA)" -H "$J" -d "{\"startDate\":\"$(day -8)\",\"endDate\":\"$(day -8)\"}")" 400
check "a date that doesn't exist is refused" "$(code -X POST $API/circles/$CA/rest-days -H "$(H $TA)" -H "$J" -d '{"startDate":"2027-02-30","endDate":"2027-03-01"}')" 400
check "teacher2 cannot take back A's rest day" "$(code -X DELETE $API/circles/$CA/rest-days/$REST -H "$(H $T2)")" 403
check "admin B cannot take back A's rest day" "$(code -X DELETE $API/circles/$CA/rest-days/$REST -H "$(H $AB)")" 404
check "teacher A takes the rest day back" "$(code -X DELETE $API/circles/$CA/rest-days/$REST -H "$(H $TA)")" 204
check "the day is in the goal again" "$(curl -s $API/student-portal/week -H "$(H $SW)" | jq -r '.days[]|select(.date=="'"$TODAY"'")|.planned')" true
# Taking back a run that began last week keeps last week's days
RLW=$($PSQL "insert into circle_rest_day(circle_id,mosque_id,start_date,end_date) values ('$CA','$MA','$(date -u -d "$WSTART -2 day" +%F)','$TODAY') returning id" | head -1)
check "a run that began last week is cut short, not removed" "$(code -X DELETE $API/circles/$CA/rest-days/$RLW -H "$(H $TA)")|$($PSQL "select to_char(end_date,'YYYY-MM-DD')||'|'||(deleted_at is null) from circle_rest_day where id='$RLW'")" "204|$(date -u -d "$WSTART -1 day" +%F)|true"
# A session missed on a rest day isn't an absence: no comeback is counted after it
$PSQL "update attendance set status='PRESENT' where session_id='00000000-0000-4000-b000-000000000002' and student_id='$STW';
 update attendance set status='ABSENT' where session_id='00000000-0000-4000-b000-000000000003' and student_id='$STW';
 insert into circle_rest_day(circle_id,mosque_id,start_date,end_date) values ('$CA','$MA','$(day -37)','$(day -37)')" >/dev/null
check "a session missed on a rest day isn't an absence" "$(curl -s $API/student-portal/week -H "$(H $SW)" | jq .comebacks)" 0

# --- Review at home: once a day, small points, pages the student memorized, stability unchanged ---
$PSQL "insert into page_memory(student_id,page,mosque_id,stability,difficulty,state,reps,lapses,last_review,learned) values
 ('$STW',585,'$MA',10,5,2,1,0,now(),true), ('$STW',586,'$MA',10,5,2,1,0,now(),true), ('$STW',587,'$MA',10,5,2,1,0,now(),false)" >/dev/null
check "nothing marked yet today" "$(curl -s $API/student-portal/home-review -H "$(H $SW)" | jq -r '"\(.pages)|\(.today)"')" "null|$TODAY"
check "a page the student hasn't memorized is refused" "$(code -X POST $API/student-portal/home-review -H "$(H $SW)" -H "$J" -d '{"pages":[585,587]}')" 400
check "no pages is refused" "$(code -X POST $API/student-portal/home-review -H "$(H $SW)" -H "$J" -d '{"pages":[]}')" 400
check "the same page twice is refused" "$(code -X POST $API/student-portal/home-review -H "$(H $SW)" -H "$J" -d '{"pages":[585,585]}')" 400
XP0=$($PSQL "select earned_xp from student where id='$STW'")
HR=$(curl -s -X POST $API/student-portal/home-review -H "$(H $SW)" -H "$J" -d '{"pages":[586,585]}')
check "the student marks today's review, pages in order, with small points" "$(echo "$HR" | jq -c '.pages')|$(( $($PSQL "select earned_xp from student where id='$STW'") - XP0 ))" "[585,586]|$(echo "$HR" | jq .xp)"
check "the answer lists the level gifts and badges the points reached" "$(echo "$HR" | jq -r '"\(.unlockedMilestones | type)|\(.newAchievements | type)"')" "array|array"
check "the review is kept in mosque A" "$($PSQL "select mosque_id||'|'||to_char(day,'YYYY-MM-DD') from home_review where student_id='$STW'")" "$MA|$TODAY"
check "a second review the same day is refused" "$(code -X POST $API/student-portal/home-review -H "$(H $SW)" -H "$J" -d '{"pages":[585]}')" 409
check "points come once a day" "$(( $($PSQL "select earned_xp from student where id='$STW'") - XP0 ))" "$(echo "$HR" | jq .xp)"
check "a review at home doesn't change stability" "$($PSQL "select string_agg(stability::text,',' order by page) from page_memory where student_id='$STW'")" "10,10,10"
check "mosque B's student doesn't see A's review" "$(curl -s $API/student-portal/home-review -H "$(H $SB)" | jq -r .pages)" null
# A memorized page kept under mosque A doesn't count for mosque B's student: only the mosque filter stops it
$PSQL "insert into page_memory(student_id,page,mosque_id,stability,difficulty,state,reps,lapses,last_review,learned) values ('$STB',585,'$MA',10,5,2,1,0,now(),true)" >/dev/null
check "a page kept under another mosque doesn't count" "$(code -X POST $API/student-portal/home-review -H "$(H $SB)" -H "$J" -d '{"pages":[585]}')" 400
check "staff can't use the student's review" "$(code -X POST $API/student-portal/home-review -H "$(H $TA)" -H "$J" -d '{"pages":[585]}')" 403
# Those pages came from no recitation, so the stability rebuild check later would differ
$PSQL "delete from page_memory where student_id in ('$STW','$STB')" >/dev/null

# --- The weekly league, the only ranking: the first three and the student's own place, never the bottom ---
LG=$(curl -s $API/student-portal/leaderboard/league -H "$(H $SA)")
check "the league shows at most three at the top, no whole table and nothing about moving down" "$(echo "$LG" | jq -r '"\(.top|length<=3)|\(has("students"))|\([.top[]|has("relegationZone")]|any)"')" "true|false|false"
check "a student with points has their own place; without points, none" "$(echo "$LG" | jq -r 'if .me then (.me.id == "'"$STA"'" and .me.weeklyXp > 0) else true end')|$(curl -s $API/student-portal/leaderboard/league -H "$(H $SB)" | jq -r '.me')" "true|null"
check "mosque A's league has no student of mosque B" "$(echo "$LG" | jq --arg b "$STB" '[.top[],.me|select(.id==$b)]|length')" 0
check "mosque B's student gets mosque B's league, with its own row" "$(code $API/student-portal/leaderboard/league -H "$(H $SB)")|$($PSQL "select mosque_id from student_league where student_id='$STB' order by week_start desc limit 1")" "200|$MB"
check "the circle and mosque boards are gone" "$(code $API/student-portal/leaderboard/circle -H "$(H $SA)")|$(code $API/student-portal/leaderboard/mosque -H "$(H $SA)")" "404|404"
# League points come from recitations the teacher heard, at most the daily cap a session day (the week student has none yet)
RKEY2="e2e-$(date +%s%N)-recitation"; BR=$(curl -s -X POST $API/progress/recitations/bulk -H "$(H $TA)" -H "$J" -H "Idempotency-Key: $RKEY2" -d "{\"studentId\":\"$STW\",\"sessionId\":\"$SID\",\"details\":[{\"pageNumber\":10,\"type\":\"REVIEW\",\"quality\":\"EXCELLENT\"},{\"pageNumber\":11,\"type\":\"REVIEW\",\"quality\":\"EXCELLENT\"},{\"pageNumber\":12,\"type\":\"REVIEW\",\"quality\":\"EXCELLENT\"}]}")
BRXP=$(echo "$BR" | jq '[.recitations[].xpAwarded]|add')
check "three excellent pages bring league points, up to the daily cap" "$BRXP|$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .me.weeklyXp)" "150|100"
BR2=$(curl -s -X POST $API/progress/recitations/bulk -H "$(H $TA)" -H "$J" -H "Idempotency-Key: $RKEY2" -d "{\"studentId\":\"$STW\",\"sessionId\":\"$SID\",\"details\":[{\"pageNumber\":10,\"type\":\"REVIEW\",\"quality\":\"EXCELLENT\"},{\"pageNumber\":11,\"type\":\"REVIEW\",\"quality\":\"EXCELLENT\"},{\"pageNumber\":12,\"type\":\"REVIEW\",\"quality\":\"EXCELLENT\"}]}")
check "a recitation sent twice with one save key is recorded once" "$([ "$(echo "$BR" | jq -c '[.recitations[].id]')" = "$(echo "$BR2" | jq -c '[.recitations[].id]')" ] && echo same)|$($PSQL "select count(*) from recitation where student_id='$STW' and page_number in (10,11,12) and deleted_at is null")" "same|3"
check "more recitations on the same session day bring no more league points" "$(curl -s -o /dev/null -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STW\",\"sessionId\":\"$SID\",\"pageNumber\":13,\"type\":\"REVIEW\",\"quality\":\"EXCELLENT\"}"; curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .me.weeklyXp)" 100
# The weekly circle league (ADR 0001): a student of another circle with more points, in the same tier,
# would top the table if it were the mosque's
WKSTART=$($PSQL "select to_char(max(week_start),'YYYY-MM-DD') from student_league where student_id='$STW'")
if [ "$WKSTART" = "$($PSQL "select to_char(current_date,'YYYY-MM-DD')")" ]; then
  echo "SKIP  circle league check (the week started today)"
else
  OSIDS=$($PSQL "insert into session(id,date,status,circle_id,mosque_id)
     select gen_random_uuid(), d::date, 'CLOSED', st.circle_id, '$MA' from student st, generate_series('$WKSTART'::date, current_date, '1 day') d where st.id='$OTH' returning id" | paste -sd, -)
  OSQL="'$(echo "$OSIDS" | sed "s/,/','/g")'"
  $PSQL "insert into recitation(type,quality,page_number,mistakes_count,student_id,session_id,xp_awarded,reward_seen,mosque_id)
     select 'REVIEW','EXCELLENT',20,0,'$OTH',id,100,true,'$MA' from session where id in ($OSQL);
   insert into student_league(student_id,tier_id,week_start,weekly_xp,mosque_id)
     select '$OTH', tier_id, week_start, 0, '$MA' from student_league where student_id='$STW' and week_start='$WKSTART'
     on conflict (student_id, week_start) do update set tier_id = excluded.tier_id" >/dev/null
  CL=$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)")
  check "the league is the circle's: a student of another circle with the most points isn't in it" "$(echo "$CL" | jq --arg o "$OTH" '[.top[]|select(.id==$o)]|length')|$(echo "$CL" | jq --argjson p "$(( 100 * $(echo "$OSIDS" | tr ',' '\n' | wc -l) ))" '$p >= (.top[0].weeklyXp // 0)')" "0|true"
  # Those recitations came with no stability refresh, so the rebuild check later would differ
  $PSQL "delete from recitation where session_id in ($OSQL)" >/dev/null
fi
# A past session of this week counts on its own day; one from a settled week brings nothing
PAST=00000000-0000-4000-b000-000000000071
OLD=00000000-0000-4000-b000-000000000072
LWS=$($PSQL "select to_char(max(week_start),'YYYY-MM-DD') from student_league where student_id='$STW'")
PASTDAY=$($PSQL "select to_char(greatest('$LWS'::date, current_date - 1),'YYYY-MM-DD')")
$PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('$PAST','$PASTDAY','CLOSED','$CA','$MA'), ('$OLD',('$LWS'::date - 3),'CLOSED','$CA','$MA')" >/dev/null
check "a recitation in a session of an earlier week is saved and brings no points to this week" "$(code -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STW\",\"sessionId\":\"$OLD\",\"pageNumber\":14,\"type\":\"REVIEW\",\"quality\":\"GOOD\"}")|$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .me.weeklyXp)" "201|100"
if [ "$PASTDAY" != "$($PSQL "select to_char(date,'YYYY-MM-DD') from session where id='$SID'")" ]; then
  check "an earlier session day of this week brings its own points" "$(code -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STW\",\"sessionId\":\"$PAST\",\"pageNumber\":15,\"type\":\"REVIEW\",\"quality\":\"GOOD\"}")|$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .me.weeklyXp)" "201|$((100 + $($PSQL "select xp_awarded from recitation where session_id='$PAST'")))"
else
  echo "SKIP  an earlier session day of this week (the week started today)"
fi
# The week's settlement counts the points again from the record: a stored number that is off doesn't decide.
# A week settles a day after it ends, so on a Saturday (the grace day) last week can't settle yet.
if [ "$(TZ=Asia/Damascus date +%u)" = 6 ]; then
  echo "SKIP  league settlement checks (today is the grace day)"
else
PREVWK=$($PSQL "select to_char('$LWS'::date - 7,'YYYY-MM-DD')")
$PSQL "insert into student_league(student_id,tier_id,week_start,weekly_xp,mosque_id) values ('$STW',(select id from league_tier order by rank limit 1),'$PREVWK',999,'$MA')" >/dev/null
# A student with no points that week, and one whose first recitation is typed in late for that week
STZ1=00000000-0000-4000-a000-0000000000f1; STZ2=00000000-0000-4000-a000-0000000000f2
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$STZ1','Quiet Student','$CA','$MA'), ('$STZ2','Late Student','$CA','$MA');
 insert into student_league(student_id,tier_id,week_start,weekly_xp,mosque_id) values ('$STZ1',(select id from league_tier order by rank limit 1),'$PREVWK',0,'$MA')" >/dev/null
check "a late recitation for an open earlier week joins its league" "$(code -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STZ2\",\"sessionId\":\"$OLD\",\"pageNumber\":16,\"type\":\"REVIEW\",\"quality\":\"GOOD\"}")|$($PSQL "select count(*) from student_league where student_id='$STZ2' and week_start='$PREVWK'")" "201|1"
curl -s -o /dev/null -X POST $API/gamification/admin/leagues/process-weekly-reset -H "$(H $AA)"
check "the settlement ranks on points counted again from the recitations" "$($PSQL "select weekly_xp||'|'||result from student_league where student_id='$STW' and week_start='$PREVWK'")" "$(( $($PSQL "select xp_awarded from recitation where session_id='$OLD' and student_id='$STW'") ))|promoted"
check "the week the student already opened moves to the league they reached" "$($PSQL "select t.rank from student_league sl join league_tier t on t.id=sl.tier_id where sl.student_id='$STW' and sl.week_start='$LWS'")" 2
check "league weeks start on the mosque's Saturday" "$($PSQL "select extract(dow from '$LWS'::date)")" 6
check "a week without points keeps no place and shows no result" "$($PSQL "select coalesce(final_rank::text,'none')||'|'||(result_seen_at is not null) from student_league where student_id='$STZ1' and week_start='$PREVWK'")" "none|true"
STZ3=00000000-0000-4000-a000-0000000000f3
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$STZ3','New Student','$CA','$MA')" >/dev/null
check "a settled week takes no one new" "$(code -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STZ3\",\"sessionId\":\"$OLD\",\"pageNumber\":17,\"type\":\"REVIEW\",\"quality\":\"GOOD\"}")|$($PSQL "select count(*) from student_league where student_id='$STZ3'")" "201|0"
fi

# --- Circle challenges: a goal for the whole circle (reference study, part 5) ---
GOAL=c2222222-2222-4222-a222-222222222222
check "teacher A sees the demo circle's goal with its progress" "$(curl -s $API/circles/$CA/challenges -H "$(H $TA)" | jq -r "[.challenges[]|select(.id==\"$GOAL\")][0] | \"\(.target)|\(.progress>=0)|\(.weeklyCap)\"")" "120|true|10"
CH='{"metric":"REVIEW_PAGES","target":50,"weeklyCap":5,"startDate":"'"$TODAY"'","endDate":"'"$(day +20)"'"}'
check "a second goal in the same days is refused" "$(code -X POST $API/circles/$CA/challenges -H "$(H $TA)" -H "$J" -d "$CH")" 409
check "teacher2 cannot set a goal for teacher A's circle" "$(code -X POST $API/circles/$CA3/challenges -H "$(H $T2)" -H "$J" -d "$CH")" 403
check "admin B cannot set a goal for A's circle" "$(code -X POST $API/circles/$CA3/challenges -H "$(H $AB)" -H "$J" -d "$CH")" 404
check "admin B cannot list A's goals" "$(code $API/circles/$CA/challenges -H "$(H $AB)")" 404
check "a student cannot set a goal" "$(code -X POST $API/circles/$CA3/challenges -H "$(H $SW)" -H "$J" -d "$CH")" 403
check "a goal can't end before it starts" "$(code -X POST $API/circles/$CA3/challenges -H "$(H $TA)" -H "$J" -d '{"metric":"NEW_PAGES","target":5,"weeklyCap":1,"startDate":"'"$(day +5)"'","endDate":"'"$TODAY"'"}')" 400
check "a goal can't last more than 62 days" "$(code -X POST $API/circles/$CA3/challenges -H "$(H $TA)" -H "$J" -d '{"metric":"NEW_PAGES","target":5,"weeklyCap":1,"startDate":"'"$TODAY"'","endDate":"'"$(day +62)"'"}')" 400
check "a goal can't start in the past" "$(code -X POST $API/circles/$CA3/challenges -H "$(H $TA)" -H "$J" -d '{"metric":"NEW_PAGES","target":5,"weeklyCap":1,"startDate":"'"$(day -3)"'","endDate":"'"$(day +5)"'"}')" 400
check "a goal needs a known measure" "$(code -X POST $API/circles/$CA3/challenges -H "$(H $TA)" -H "$J" -d '{"metric":"XP","target":5,"weeklyCap":1,"startDate":"'"$TODAY"'","endDate":"'"$(day +5)"'"}')" 400
G3=$(curl -s -X POST $API/circles/$CA3/challenges -H "$(H $TA)" -H "$J" -d "$CH" | jq -r .id)
check "teacher A sets a goal for their other circle, in mosque A" "$($PSQL "select mosque_id||'|'||circle_id from circle_challenge where id='$G3'")" "$MA|$CA3"
check "teacher2 cannot remove it" "$(code -X DELETE $API/circles/$CA3/challenges/$G3 -H "$(H $T2)")" 403
check "admin B cannot remove it" "$(code -X DELETE $API/circles/$CA3/challenges/$G3 -H "$(H $AB)")" 404
check "the supervisor removes it" "$(code -X DELETE $API/circles/$CA3/challenges/$G3 -H "$(H $SUP)")" 204
# The student sees the circle's goal; a goal reached while they took part is their badge
GOLD=$($PSQL "insert into circle_challenge(circle_id,mosque_id,metric,target,weekly_cap,start_date,end_date) values ('$CA','$MA','ATTENDANCE',1,1,'$(day -40)','$(day -35)') returning id" | head -1)
CG=$(curl -s $API/student-portal/circle-goal -H "$(H $SW)")
check "the student sees the circle's goal running now" "$(echo "$CG" | jq -r '"\(.current.id)|\(.current.target)|\(.current.myWeek>=0)"')" "$GOAL|120|true"
check "a goal the circle reached while the student came is their badge" "$(echo "$CG" | jq "[.badges[]|select(.id==\"$GOLD\")]|length")" 1
check "mosque B's student sees neither A's goal nor A's badges" "$(curl -s $API/student-portal/circle-goal -H "$(H $SB)" | jq -r "\"\(.current.id // \"none\")|\([.badges[]|select(.id==\"$GOLD\" or .id==\"$GOAL\")]|length)\"")" "none|0"
check "an ended goal stays as it was" "$(code -X DELETE $API/circles/$CA/challenges/$GOLD -H "$(H $TA)")" 400

# --- Seasons (ADR 0003): 8 weeks, the league starts again, the archive ---
SEND=d3333333-3333-4333-a333-333333333331; SRUN=d3333333-3333-4333-a333-333333333332; SNEXT=d3333333-3333-4333-a333-333333333333
check "staff read the mosque's seasons; a student can't read the staff list" "$(curl -s $API/seasons -H "$(H $TA)" | jq "[.seasons[]|select(.id==\"$SRUN\")]|length")|$(code $API/seasons -H "$(H $SW)")" "1|403"
check "admin B's list hides A's seasons" "$(curl -s $API/seasons -H "$(H $AB)" | jq "[.seasons[]|select(.id==\"$SRUN\")]|length")" 0
FREE=$($PSQL "select to_char(ends_on + 1,'YYYY-MM-DD') from season where id='$SNEXT'")
SEA() { echo "{\"name\":\"$1\",\"startsOn\":\"$2\"}"; }
check "a teacher cannot set a season" "$(code -X POST $API/seasons -H "$(H $TA)" -H "$J" -d "$(SEA Summer $FREE)")" 403
check "a season sharing weeks with the next one is refused" "$(code -X POST $API/seasons -H "$(H $AA)" -H "$J" -d "$(SEA Summer "$($PSQL "select to_char(starts_on + 7,'YYYY-MM-DD') from season where id='$SNEXT'")")")" 409
check "a season starts on a Saturday, after today" "$(code -X POST $API/seasons -H "$(H $AA)" -H "$J" -d "$(SEA Summer "$(date -u -d "$FREE 1 day" +%F)")")|$(code -X POST $API/seasons -H "$(H $AB)" -H "$J" -d "$(SEA Summer "$($PSQL "select to_char(current_date - ((extract(dow from current_date)::int + 1) % 7),'YYYY-MM-DD')")")")" "400|400"
check "a season needs a name" "$(code -X POST $API/seasons -H "$(H $AA)" -H "$J" -d "$(SEA '   ' $FREE)")" 400
S4=$(curl -s -X POST $API/seasons -H "$(H $AA)" -H "$J" -d "$(SEA Summer $FREE)" | jq -r .id)
check "admin A sets a season of 8 weeks in mosque A" "$($PSQL "select mosque_id||'|'||(ends_on - starts_on) from season where id='$S4'")" "$MA|55"
check "admin B cannot change or remove it" "$(code -X PATCH $API/seasons/$S4 -H "$(H $AB)" -H "$J" -d '{"name":"hacked"}')|$(code -X DELETE $API/seasons/$S4 -H "$(H $AB)")" "404|404"
LATER=$(date -u -d "$FREE 7 day" +%F)
check "its start moves while it hasn't started" "$(code -X PATCH $API/seasons/$S4 -H "$(H $AA)" -H "$J" -d "{\"startsOn\":\"$LATER\"}")|$($PSQL "select to_char(starts_on,'YYYY-MM-DD')||'|'||(ends_on - starts_on) from season where id='$S4'")" "200|$LATER|55"
check "a running season keeps its dates and takes a new story" "$(code -X PATCH $API/seasons/$SRUN -H "$(H $AA)" -H "$J" -d "{\"startsOn\":\"$LATER\"}")|$(code -X PATCH $API/seasons/$SRUN -H "$(H $AA)" -H "$J" -d '{"story":"A new story"}')" "400|200"
check "a running season stays; one that hasn't started can be removed" "$(code -X DELETE $API/seasons/$SRUN -H "$(H $AA)")|$(code -X DELETE $API/seasons/$S4 -H "$(H $AA)")" "400|204"
# The student's season, counted from the record; an ended one they took part in is their archive
ENDDAY=$($PSQL "select to_char(starts_on + 3,'YYYY-MM-DD') from season where id='$SEND'")
SSE=00000000-0000-4000-b000-0000000000a1
$PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('$SSE','$ENDDAY','CLOSED','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status) values ('$SSE','$STW','$MA','PRESENT')" >/dev/null
SS=$(curl -s $API/student-portal/season -H "$(H $SW)")
check "the student sees the running season in its third week, and the next one" "$(echo "$SS" | jq -r '"\(.current.id)|\(.current.week)|\(.next.id)"')" "$SRUN|3|$SNEXT"
check "the running season counts the student's days from the record" "$(echo "$SS" | jq .current.mine.days)" "$($PSQL "select count(distinct s.date) from attendance a join session s on s.id=a.session_id and s.deleted_at is null where a.student_id='$STW' and a.deleted_at is null and a.status in ('PRESENT','LATE') and s.date between (select starts_on from season where id='$SRUN') and (select ends_on from season where id='$SRUN')")"
check "an ended season the student came to is in their archive, with their days" "$(echo "$SS" | jq -r "[.archive[]|select(.id==\"$SEND\")][0].mine.days")" "$($PSQL "select count(distinct s.date) from attendance a join session s on s.id=a.session_id and s.deleted_at is null where a.student_id='$STW' and a.deleted_at is null and a.status in ('PRESENT','LATE') and s.date between (select starts_on from season where id='$SEND') and (select ends_on from season where id='$SEND')")"
check "mosque B's student sees none of A's seasons" "$(curl -s $API/student-portal/season -H "$(H $SB)" | jq -r '"\(.current.id // "none")|\(.next.id // "none")|\(.archive|length)"')" "none|none|0"
# A season that ended within the week shows its ending
$PSQL "update season set ends_on = current_date - 1, starts_on = current_date - 56 where id='$SEND'" >/dev/null
$PSQL "update session set date = current_date - 20 where id='$SSE'" >/dev/null
check "a season that ended yesterday shows its ending to a student who took part" "$(curl -s $API/student-portal/season -H "$(H $SW)" | jq -r '.ending.id')" "$SEND"
$PSQL "update season set starts_on = '$(date -u -d "$($PSQL "select to_char(starts_on,'YYYY-MM-DD') from season where id='$SRUN'") -56 day" +%F)', ends_on = '$($PSQL "select to_char(starts_on - 1,'YYYY-MM-DD') from season where id='$SRUN'")' where id='$SEND';
 update session set deleted_at = now() where id='$SSE'" >/dev/null
# A season's first week starts everyone in the first league
LWS2=$($PSQL "select to_char(max(week_start),'YYYY-MM-DD') from student_league where student_id='$STW'")
TIER=$($PSQL "select tier_id from student_league where student_id='$STW' and week_start='$LWS2'")
SFRESH=00000000-0000-4000-b000-0000000000a2
$PSQL "update student_league set tier_id=(select id from league_tier order by rank desc limit 1) where student_id='$STW' and week_start < '$LWS2';
 delete from student_league where student_id='$STW' and week_start='$LWS2';
 insert into season(id,mosque_id,name,starts_on,ends_on) values ('$SFRESH','$MB','Other mosque','$LWS2','$LWS2'::date + 55)" >/dev/null
check "another mosque's season doesn't restart this mosque's league" "$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .leagueRank)" "$($PSQL "select rank from league_tier order by rank desc limit 1")"
$PSQL "delete from student_league where student_id='$STW' and week_start='$LWS2'; update season set mosque_id='$MA' where id='$SFRESH'" >/dev/null
check "a season's first week starts the student in the first league" "$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .leagueRank)" "$($PSQL "select rank from league_tier order by rank limit 1")"
check "an examiner reads the seasons" "$(code $API/seasons -H "$(H $EXA)")" 200
# The week before a season moves no one up
SPRE=00000000-0000-4000-b000-0000000000a3
$PSQL "insert into season(id,mosque_id,name,starts_on,ends_on) values ('$SPRE','$MA','Next week','$LWS2'::date + 7,'$LWS2'::date + 62)" >/dev/null
check "the week before a season shows no promotion places" "$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .promotionCount)" 0
$PSQL "delete from season where id='$SPRE'" >/dev/null
# A student who missed the season's first week also starts in the first league in a later week of it
$PSQL "delete from student_league where student_id='$STW' and week_start='$LWS2'; update season set starts_on = '$LWS2'::date - 7, ends_on = '$LWS2'::date + 48 where id='$SFRESH';
 update student_league set tier_id=(select id from league_tier order by rank desc limit 1) where student_id='$STW' and week_start < '$LWS2'::date - 7;
 delete from student_league where student_id='$STW' and week_start = '$LWS2'::date - 7" >/dev/null
check "a student who missed a season's first week starts in the first league too" "$(curl -s $API/student-portal/leaderboard/league -H "$(H $SW)" | jq .leagueRank)" "$($PSQL "select rank from league_tier order by rank limit 1")"
check "a season's story is cleared with null, and a null name is refused" "$(code -X PATCH $API/seasons/$SRUN -H "$(H $AA)" -H "$J" -d '{"story":null}')|$($PSQL "select coalesce(story,'none') from season where id='$SRUN'")|$(code -X PATCH $API/seasons/$SRUN -H "$(H $AA)" -H "$J" -d '{"name":null}')" "200|none|400"
$PSQL "delete from season where id='$SFRESH'; update student_league set tier_id=$TIER where student_id='$STW' and week_start='$LWS2'" >/dev/null

# --- Gentle reminders (ADR 0004): one a day at the student's time, and "don't miss twice" ---
STR=00000000-0000-4000-a000-0000000000f4
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$STR','Reminded Student','$CA','$MA')" >/dev/null
SR=$(slogin $STR "$AA")
check "a student's daily reminder starts off" "$(curl -s $API/student-portal/reminder -H "$(H $SR)" | jq -r '.time // "off"')" off
check "the student picks a quarter hour from 07:00 to 20:45" "$(code -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{"time":"09:00"}')|$($PSQL "select reminder_time from student where id='$STR'")" "200|09:00"
check "a picked time shows as off while no phone of the student can get it" "$(curl -s $API/student-portal/reminder -H "$(H $SR)" | jq -r '.time // "off"')" off
check "a time at night, off the quarter hour or missing is refused" "$(code -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{"time":"21:00"}')|$(code -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{"time":"16:10"}')|$(code -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{}')" "400|400|400"
check "another student's reminder stays as it was, and staff can't set one" "$(curl -s $API/student-portal/reminder -H "$(H $SB)" | jq -r '.time // "off"')|$(code -X PUT $API/student-portal/reminder -H "$(H $TA)" -H "$J" -d '{"time":"09:00"}')" "off|403"
check "a push subscription needs a browser push service and its keys" "$(code -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d '{"endpoint":"https://10.0.0.5/admin","keys":{"auth":"a","p256dh":"b"}}')|$(code -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d '{"endpoint":"https://fcm.googleapis.com/fcm/send/x"}')" "400|400"
check "a push key of the wrong size is refused" "$(code -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d '{"endpoint":"https://fcm.googleapis.com/fcm/send/x","keys":{"auth":"a","p256dh":"b"}}')" 400
check "a p256dh that isn't a public key is refused" "$(code -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"https://fcm.googleapis.com/fcm/send/x\",\"keys\":{\"auth\":\"$(printf 'A%.0s' $(seq 22))\",\"p256dh\":\"$(printf 'A%.0s' $(seq 87))\"}}")" 400
EP='https://fcm.googleapis.com/fcm/send/e2e-phone'
# Keys of the sizes a browser gives (16 and 65 bytes, base64url)
PK="{\"auth\":\"$(printf 'A%.0s' $(seq 22))\",\"p256dh\":\"B$(printf 'A%.0s' $(seq 86))\"}"
check "the student turns notifications on" "$(code -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP\",\"keys\":$PK}")|$($PSQL "select count(*) from push_subscription where student_id='$STR' and is_active")" "201|1"
check "with a phone on, the reminder shows its time" "$(curl -s $API/student-portal/reminder -H "$(H $SR)" | jq -r '.time')" "09:00"
check "the reminder says whether the asking device is one that gets it" "$(curl -s "$API/student-portal/reminder?endpoint=$EP" -H "$(H $SR)" | jq .here)|$(curl -s "$API/student-portal/reminder?endpoint=$EP-other" -H "$(H $SR)" | jq .here)|$(curl -s "$API/student-portal/reminder?endpoint=$EP" -H "$(H $SW)" | jq .here)" "true|false|false"
check "saving the time says whether the asking device gets it" "$(curl -s -X PUT "$API/student-portal/reminder?endpoint=$EP" -H "$(H $SR)" -H "$J" -d '{"time":"09:00"}' | jq .here)" true
$PSQL "update student set reminder_set_at = now() - interval '1 day' where id='$STR'" >/dev/null
curl -s -o /dev/null -X DELETE $API/student-portal/push/unsubscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP\"}"
curl -s -o /dev/null -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP\",\"keys\":$PK}"
check "turning a phone back on counts as turning the reminder on now" "$($PSQL "select reminder_set_at > now() - interval '1 minute' from student where id='$STR'")" t
SET1=$($PSQL "select reminder_set_at from student where id='$STR'")
sleep 1
check "saving the same time again while it is on keeps when it was set" "$(code -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{"time":"09:00"}')|$([ "$($PSQL "select reminder_set_at from student where id='$STR'")" = "$SET1" ] && echo same)" "200|same"
# Who would be reminded at a moment, from the built API (a dry run: it sends and marks nothing)
MTZ=$($PSQL "select coalesce(time_zone,'UTC') from mosque where id='$MA'")
at() { date -u -d "TZ=\"$MTZ\" $TODAY $1" +%FT%TZ; }
# (the running API's own quarter-hour run may have reminded the student meanwhile; only the claim checks set it)
due() { [ -n "${KEEP_REMINDED:-}" ] || $PSQL "update student set reminded_on=null where id='$STR'" >/dev/null
  (cd "$(dirname "$0")/../../apps/api" && node dist/reminders-due.js "$(at "$1")") | awk -v id="$STR" '$1==id{print $2}'; }
$PSQL "update student set reminder_set_at = now() - interval '1 day' where id='$STR'" >/dev/null
check "the daily reminder is due within half an hour of the student's time, not before or after" "$(due 09:00)|$(due 09:15)|$(due 08:45)|$(due 09:30)" "daily|daily||"
$PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('00000000-0000-4000-b000-0000000000a4','$(day -1)','CLOSED','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status,recorded_at) values ('00000000-0000-4000-b000-0000000000a4','$STR','$MA','ABSENT',now())" >/dev/null
check "after an absence, the day's reminder says the circle waits" "$(due 09:00)" comeBack
$PSQL "update attendance set recorded_at=null where student_id='$STR'" >/dev/null
check "a register the teacher hasn't saved says nothing about an absence" "$(due 09:00)" daily
$PSQL "update attendance set recorded_at=now() where student_id='$STR'" >/dev/null
$PSQL "update attendance set status='EXCUSED' where student_id='$STR'" >/dev/null
check "an excused session is no absence" "$(due 09:00)" daily
$PSQL "update student set reminded_on='$TODAY' where id='$STR'" >/dev/null
check "one reminder a day at most" "$(KEEP_REMINDED=1 due 09:00)" ""
$PSQL "update student set reminded_on=null where id='$STR'; insert into home_review(student_id,mosque_id,day,pages) values ('$STR','$MA','$TODAY','{1}')" >/dev/null
check "a day already done gets no reminder" "$(due 09:00)" ""
$PSQL "delete from home_review where student_id='$STR';
 insert into session(id,date,status,circle_id,mosque_id) values ('00000000-0000-4000-b000-0000000000a5','$TODAY','OPEN','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status) values ('00000000-0000-4000-b000-0000000000a5','$STR','$MA','PRESENT')" >/dev/null
check "an opened register that starts everyone present doesn't count as came" "$(due 09:00)" daily
$PSQL "update attendance set recorded_at=now() where session_id='00000000-0000-4000-b000-0000000000a5'" >/dev/null
check "a saved attendance today counts as came" "$(due 09:00)" ""
$PSQL "delete from attendance where session_id='00000000-0000-4000-b000-0000000000a5'; delete from session where id='00000000-0000-4000-b000-0000000000a5'" >/dev/null
$PSQL "insert into circle_rest_day(circle_id,mosque_id,start_date,end_date) values ('$CA','$MA','$TODAY','$TODAY')" >/dev/null
check "the circle's rest day gets no reminder" "$(due 09:00)" ""
$PSQL "delete from circle_rest_day where circle_id='$CA' and start_date='$TODAY' and end_date='$TODAY'" >/dev/null
check "the same phone signed in by another student gets that student's pushes only" "$(code -X POST $API/student-portal/push/subscribe -H "$(H $SW)" -H "$J" -d "{\"endpoint\":\"$EP\",\"keys\":$PK}")|$($PSQL "select count(*) from push_subscription where endpoint='$EP' and student_id='$STR'")" "201|0"
check "turning off on a shared phone leaves another student's reminder there" "$(curl -s -X DELETE $API/student-portal/push/unsubscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP\"}" | jq .removed)|$($PSQL "select count(*) from push_subscription where endpoint='$EP' and student_id='$STW'")" "false|1"
check "a student without notifications on is never due" "$(due 09:00)" ""
check "turning the reminder off drops the student's phones" "$(code -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP-2\",\"keys\":$PK}")|$(code -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{"time":null}')|$($PSQL "select count(*) from push_subscription where student_id='$STR'")" "201|200|0"
$PSQL "delete from push_subscription where endpoint='$EP'" >/dev/null
# (the API here runs without push keys: a second one starts with throwaway keys, as after a key change, and stops)
KEYS=$(cd "$(dirname "$0")/../../apps/api" && node -e "const k=require('web-push').generateVAPIDKeys();console.log(k.publicKey+' '+k.privateKey)")
KAPI="http://127.0.0.1:$(( ${PORT:-3001} + 7 ))/api"
# (runs what it's given while that API is up; kept clear of a quarter hour, when its timed jobs would run)
with_keys() {
  local pid
  while [ $(( $(date -u +%s) % 900 )) -gt 780 ]; do sleep 5; done
  (cd "$(dirname "$0")/../../apps/api" && exec env PORT=$(( ${PORT:-3001} + 7 )) VAPID_PUBLIC_KEY=${KEYS% *} VAPID_PRIVATE_KEY=${KEYS#* } node dist/main >/dev/null 2>&1) &
  pid=$!
  for _ in $(seq 1 60); do curl -s -o /dev/null "$KAPI" && break; sleep 1; done
  [ $# -gt 0 ] && eval "$1"
  kill $pid; wait $pid 2>/dev/null
}
for e in 3 4; do curl -s -o /dev/null -X POST $API/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP-$e\",\"keys\":$PK}"; done
curl -s -o /dev/null -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{"time":"09:00"}'
$PSQL "update push_subscription set server_key='an-earlier-key' where endpoint='$EP-4'" >/dev/null
with_keys
check "after the server's keys change, a phone made with the earlier key is switched off; one saved before keys were kept counts as made with the key now" "$($PSQL "select string_agg(is_active::text || (server_key = '${KEYS% *}')::text, '|' order by endpoint) from push_subscription where endpoint in ('$EP-3','$EP-4')")|$(curl -s $API/student-portal/reminder -H "$(H $SR)" | jq -r '.time // "off"')" "truetrue|falsefalse|09:00"
$PSQL "update push_subscription set server_key='an-earlier-key' where endpoint='$EP-3'" >/dev/null
with_keys
check "with no phone left that can get it, the reminder shows off" "$(curl -s $API/student-portal/reminder -H "$(H $SR)" | jq -r '.time // "off"')" off
with_keys 'check "a phone subscribing with an earlier server key is refused; with the key now, it keeps that key" "$(code -X POST $KAPI/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP-5\",\"keys\":$PK,\"serverKey\":\"an-earlier-key\"}")|$(code -X POST $KAPI/student-portal/push/subscribe -H "$(H $SR)" -H "$J" -d "{\"endpoint\":\"$EP-5\",\"keys\":$PK,\"serverKey\":\"${KEYS% *}\"}")|$($PSQL "select server_key = '"'"'${KEYS% *}'"'"' from push_subscription where endpoint='"'"'$EP-5'"'"'")" "400|201|t"'
$PSQL "update push_subscription set server_key='an-earlier-key', is_active=true where endpoint='$EP-3'" >/dev/null
(cd "$(dirname "$0")/../../apps/api" && VAPID_PUBLIC_KEY=${KEYS% *} VAPID_PRIVATE_KEY=${KEYS#* } node dist/reminders-due.js >/dev/null)
check "a script's own app, whatever keys its shell has, switches no phone off" "$($PSQL "select is_active from push_subscription where endpoint='$EP-3'")" t
curl -s -o /dev/null -X PUT $API/student-portal/reminder -H "$(H $SR)" -H "$J" -d '{"time":null}'

# --- The supervisor's early warning list ---
STX=00000000-0000-4000-a000-0000000000e8
$PSQL "insert into student(id,name,circle_id,mosque_id) values ('$STX','Away Student','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status) values
 ('00000000-0000-4000-b000-000000000004','$STX','$MA','ABSENT'), ('00000000-0000-4000-b000-000000000005','$STX','$MA','ABSENT')" >/dev/null
check "an absence over four weeks old is history, not a warning" "$(curl -s $API/analytics/alerts -H "$(H $SUP)" | jq "[.[]|select(.studentId==\"$STX\")]|length")" 0
$PSQL "insert into session(id,date,status,circle_id,mosque_id) values ('00000000-0000-4000-b000-000000000006','$(day -3)','CLOSED','$CA','$MA');
 insert into attendance(session_id,student_id,mosque_id,status) values ('00000000-0000-4000-b000-000000000006','$STX','$MA','ABSENT')" >/dev/null
check "the supervisor sees two absences in a row" "$(curl -s $API/analytics/alerts -H "$(H $SUP)" | jq -r ".[]|select(.studentId==\"$STX\")|.alerts[0]|\"\(.kind)|\(.count)\"")" "ABSENT_TWICE|2"
check "admin B's list hides A's students" "$(curl -s $API/analytics/alerts -H "$(H $AB)" | jq "[.[]|select(.studentId==\"$STX\")]|length")" 0
check "a teacher cannot read the mosque's alerts" "$(code $API/analytics/alerts -H "$(H $TA)")" 403
$PSQL "update attendance set status='EXCUSED' where student_id='$STX' and session_id='00000000-0000-4000-b000-000000000005'" >/dev/null
check "an excused session is no absence" "$(curl -s $API/analytics/alerts -H "$(H $SUP)" | jq "[.[]|select(.studentId==\"$STX\")]|length")" 0

# --- How well each page is held (stability map and due review) ---
check "the recited pages get their stability at once" "$($PSQL "select count(*) from page_memory where student_id='$STA' and page in (10,11) and learned and mosque_id='$MA'")" 2
MAP=$(curl -s $API/memory/student/$STA -H "$(H $TA)")
check "the teacher reads the student's map: 30 juz, the recited page at full recall" "$(echo "$MAP" | jq -r '"\(.juz|length)|\(.pages[]|select(.page==10)|.score)|\(.juz[0].learnedPages > 0)"')" "30|100|true"
check "another mosque's admin and a teacher of another circle can't read the map; a supervisor can" "$(code $API/memory/student/$STA -H "$(H $AB)")|$(code $API/memory/student/$STA -H "$(H $T2)")|$(code $API/memory/student/$STA -H "$(H $SUP)")" "404|403|200"
check "the student reads their own map, and student B's map isn't A's" "$(curl -s $API/student-portal/memory -H "$(H $SA)" | jq -r '[.pages[].page]|index(10) != null')|$(curl -s $API/student-portal/memory -H "$(H $SB)" | jq -r '[.pages[].page]|index(10) == null')" "true|true"
REBUILD="$(cd "$(dirname "$0")/../../apps/api" && pwd)/dist/rebuild-memory.js"
if [ ! -f "$REBUILD" ]; then
  check "the API is built, so the rebuild can be checked" "missing $REBUILD" "built"
else
  SNAP="select md5(string_agg(student_id||':'||page||':'||round(stability::numeric,6)||':'||round(difficulty::numeric,6)||':'||state||':'||reps||':'||lapses||':'||learned||':'||last_review, ',' order by student_id, page)) from page_memory"
  BEFORE=$($PSQL "$SNAP")
  $PSQL "delete from page_memory where student_id='$STA'" >/dev/null
  (cd "$(dirname "$REBUILD")/.." && node dist/rebuild-memory.js >/dev/null)
  check "a rebuild from the recitations gives the same stability for every page" "$($PSQL "$SNAP")" "$BEFORE"
fi
# Make the XP step fail for student A: nothing of the recitation may stay behind
$PSQL "$(cat <<'SQL'
create function e2e_block_xp() returns trigger language plpgsql as $f$
begin
  if new.total_xp <> old.total_xp then raise exception 'e2e: XP update blocked'; end if;
  return new;
end $f$;
create trigger e2e_block_xp before update on student for each row
  when (new.id = 'f1111111-1111-4111-a111-111111111111') execute function e2e_block_xp();
SQL
)" >/dev/null
R0=$($PSQL "select count(*) from recitation where student_id='$STA'")
P0=$($PSQL "select total_points||'|'||(select count(*) from point_transaction where student_id='$STA') from student where id='$STA'")
check "recitation refused when its XP fails" "$(code -X POST $API/progress/recitations -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STA\",\"sessionId\":\"$SID\",\"pageNumber\":12,\"type\":\"NEW_LESSON\",\"quality\":\"EXCELLENT\"}" | grep -vc 201)" 1
check "bulk recitation refused when its XP fails" "$(code -X POST $API/progress/recitations/bulk -H "$(H $TA)" -H "$J" -d "{\"studentId\":\"$STA\",\"sessionId\":\"$SID\",\"details\":[{\"pageNumber\":13,\"type\":\"NEW_LESSON\",\"quality\":\"EXCELLENT\"}]}" | grep -vc 201)" 1
check "assessment refused when its XP fails" "$(code -X POST $API/progress/recitations/assess -H "$(H $TA)" -H "$J" -d "${AS//\"pageNumber\":1/\"pageNumber\":2}" | grep -vc 201)" 1
check "no recitation kept after the failures" "$($PSQL "select count(*) from recitation where student_id='$STA'")" "$R0"
check "no points kept after the failures" "$($PSQL "select total_points||'|'||(select count(*) from point_transaction where student_id='$STA') from student where id='$STA'")" "$P0"
$PSQL "drop trigger e2e_block_xp on student; drop function e2e_block_xp()" >/dev/null

# --- Store, mosque settings, analytics ---
# An item of its own for these checks, so no earlier purchase or setting counts
ITA=dddddddd-0000-4000-a000-0000000000e3
$PSQL "insert into store_item(id,name,name_ar,type,xp_cost,reward_value,mosque_id) values ('$ITA','Stock item','قطعة للتجربة','REAL_WORLD',10,'x','$MA')" >/dev/null
$PSQL "update student set total_xp=100000, current_level=50 where id='$STB'" >/dev/null
check "student B cannot buy A's store item" "$(code -X POST $API/student-portal/store/$ITA/purchase -H "$(H $SB)")" 404
# Limited stock: two students buy the last unit at the same time, only one gets it
S2=f2222222-2222-4222-a222-222222222222
$PSQL "update store_item set stock=1, max_per_student=null, min_level=1, is_active=true where id='$ITA'; update student set total_xp=100000, current_level=50 where id in ('$STA','$S2')" >/dev/null
SA2=$(slogin $S2 "$AA")
for tok in "$SA" "$SA2"; do curl -s -o /dev/null -w '%{http_code}\n' -X POST $API/student-portal/store/$ITA/purchase -H "$(H $tok)" & done > $TMP/stock_codes; wait
check "last unit sold once" "$(grep -c 201 $TMP/stock_codes)" 1
check "stock never negative" "$($PSQL "select stock from store_item where id='$ITA'")" 0
check "one purchase recorded" "$($PSQL "select count(*) from store_purchase where item_id='$ITA'")" 1

# --- Shields, refunds and admin edits change only the fields they need ---
ITC=$(curl -s -X POST $API/gamification/admin/store-items -H "$(H $AA)" -H "$J" -d '{"name":"Pen","nameAr":"قلم","type":"REAL_WORLD","xpCost":200,"rewardValue":"pen","icon":"🖊️"}' | jq -r .id)
$PSQL "update student set total_xp=1200, earned_xp=5000, current_level=50 where id='$STA'" >/dev/null
check "student buys the pen" "$(code -X POST $API/student-portal/store/$ITC/purchase -H "$(H $SA)")" 201
PUR=$($PSQL "select id from store_purchase where item_id='$ITC'"); BUYER=$STA
SPENT=$($PSQL "select xp_spent from store_purchase where id='$PUR'")
check "the purchase spent the item's price" "$SPENT" 200
for i in 1 2; do curl -s -o /dev/null -w '%{http_code}\n' -X PATCH $API/gamification/admin/fulfillments/$PUR -H "$(H $AA)" -H "$J" -d '{"status":"cancelled"}' & done > $TMP/cancel_codes; wait
check "two cancels at once: only one goes through" "$(sort $TMP/cancel_codes | tr '\n' ' ')" "200 400 "
check "cancelled purchase refunds its XP once, to the balance only" "$($PSQL "select total_xp||'|'||earned_xp||'|'||current_level from student where id='$BUYER'")" "$((1000+SPENT))|5000|50"
check "admin B cannot cancel A's purchase" "$(code -X PATCH $API/gamification/admin/fulfillments/$PUR -H "$(H $AB)" -H "$J" -d '{"status":"cancelled"}')" 404
# Cancelling puts the unit back in stock and frees the student's purchase limit
ITS=$(curl -s -X POST $API/gamification/admin/store-items -H "$(H $AA)" -H "$J" -d '{"name":"Mug","nameAr":"كاسة","type":"REAL_WORLD","xpCost":10,"rewardValue":"mug","icon":"☕","stock":1,"maxPerStudent":1}' | jq -r .id)
check "student buys the last mug" "$(code -X POST $API/student-portal/store/$ITS/purchase -H "$(H $SA)")" 201
check "mug sold out" "$($PSQL "select stock from store_item where id='$ITS'")" 0
PMUG=$($PSQL "select id from store_purchase where item_id='$ITS'")
check "admin cancels the mug" "$(code -X PATCH $API/gamification/admin/fulfillments/$PMUG -H "$(H $AA)" -H "$J" -d '{"status":"cancelled"}')" 200
check "cancelled mug back in stock" "$($PSQL "select stock from store_item where id='$ITS'")" 1
check "store shows the mug can be bought again" "$(curl -s $API/student-portal/store -H "$(H $SA)" | jq -r ".[]|select(.id==\"$ITS\")|.canPurchase")" true
check "student can buy the mug again" "$(code -X POST $API/student-portal/store/$ITS/purchase -H "$(H $SA)")" 201
# Editing a student's profile or login writes only those fields
$PSQL "update student set total_xp=777, total_points=55 where id='$STA'" >/dev/null
check "teacher edits own student's profile" "$(curl -s -X PATCH $API/students/$STA -H "$(H $TA)" -H "$J" -d '{"notes":"e2e note"}' | jq -r '.notes+"|"+(.totalXp|tostring)')" "e2e note|777"
check "new login keeps XP and points" "$(code -X POST $API/students/$STA/generate-credentials -H "$(H $AA)")|$($PSQL "select total_xp||'|'||total_points from student where id='$STA'")" "201|777|55"
SA=$(slogin $STA "$AA")
check "admin with no mosque cannot read my-mosque" "$(code $API/mosques/my-mosque -H "$(H $AN)")" 403
check "admin with no mosque cannot edit a mosque" "$(code -X PATCH $API/mosques/my-mosque -H "$(H $AN)" -H "$J" -d '{"name":"hacked"}')" 403
check "first mosque name unchanged" "$($PSQL "select count(*) from mosque where name='hacked'")" 0
check "admin with no mosque cannot read analytics" "$(code $API/analytics/overview -H "$(H $AN)")" 403

# --- Deleting a reward, quest or badge keeps the students' history ---
ITR=$(curl -s -X POST $API/gamification/admin/store-items -H "$(H $AA)" -H "$J" -d '{"name":"Book","nameAr":"كتاب","type":"REAL_WORLD","xpCost":10,"rewardValue":"book","icon":"📕"}' | jq -r .id)
$PSQL "update student set total_xp=1000, current_level=50 where id='$STA'" >/dev/null
check "student A buys the prize" "$(code -X POST $API/student-portal/store/$ITR/purchase -H "$(H $SA)")" 201
check "admin A deletes the prize" "$(code -X DELETE $API/gamification/admin/store-items/$ITR -H "$(H $AA)")" 200
check "deleted prize hidden from the store" "$(curl -s $API/student-portal/store -H "$(H $SA)" | jq --arg id "$ITR" '[.. | objects | select(.id?==$id)]|length')" 0
check "its purchase still waits to be handed over" "$(curl -s $API/gamification/admin/pending-fulfillments -H "$(H $AA)" | jq -r '[.[]|select(.itemName=="كتاب")]|length')" 1
check "student still sees it in purchase history" "$(curl -s $API/student-portal/store/purchases -H "$(H $SA)" | jq -r '[.[]|select(.itemName=="كتاب")]|length')" 1
PRR=$($PSQL "select id from store_purchase where item_id='$ITR'")
check "admin hands the prize over" "$(code -X PATCH $API/gamification/admin/fulfillments/$PRR -H "$(H $AA)" -H "$J" -d '{"status":"fulfilled"}')" 200
XPH=$($PSQL "select total_xp from student where id='$STA'")
check "a handed-over prize cannot be cancelled" "$(code -X PATCH $API/gamification/admin/fulfillments/$PRR -H "$(H $AA)" -H "$J" -d '{"status":"cancelled"}')" 400
check "so no XP is refunded for it" "$($PSQL "select total_xp from student where id='$STA'")" "$XPH"
QD=$(curl -s -X POST $API/gamification/admin/quests -H "$(H $AA)" -H "$J" -d '{"title":"Quest to delete","category":"QURAN","frequency":"DAILY","xpReward":5}' | jq -r .id)
curl -s -o /dev/null -X POST $API/student-portal/quests/$QD/complete -H "$(H $SA)"
curl -s -o /dev/null -X POST $API/gamification/admin/events/$EVA/quests -H "$(H $AA)" -H "$J" -d "{\"questId\":\"$QD\"}"
check "admin A deletes a completed quest" "$(code -X DELETE $API/gamification/admin/quests/$QD -H "$(H $AA)")" 200
check "deleted quest hidden from the student" "$(curl -s $API/student-portal/quests -H "$(H $SA)" | jq --arg id "$QD" '[.. | objects | select(.id?==$id)]|length')" 0
check "its completion is kept" "$($PSQL "select count(*) from quest_completion where quest_id='$QD'")" 1
check "event quest list drops the deleted quest" "$(curl -s $API/gamification/admin/events/$EVA/quests -H "$(H $AA)" | jq --arg id "$QD" '[.[]|select(.questId==$id or .quest==null)]|length')" 0
check "deleted quest cannot be edited" "$(code -X PUT $API/gamification/admin/quests/$QD -H "$(H $AA)" -H "$J" -d '{"title":"back"}')" 404
$PSQL "insert into student_achievement(student_id,achievement_id,unlocked_at) values ('$STA','$ACA',now()) on conflict do nothing" >/dev/null
check "admin A deletes a badge" "$(code -X DELETE $API/gamification/admin/achievements/$ACA -H "$(H $AA)")" 200
check "the student's badge record is kept" "$($PSQL "select count(*) from student_achievement where achievement_id='$ACA'")" 1
$PSQL "update student_milestones set is_claimed=false where student_id='$STA' and milestone_id='$MSA'" >/dev/null
SMA=$($PSQL "select id from student_milestones where student_id='$STA' and milestone_id='$MSA'")
check "admin A deletes a milestone" "$(code -X DELETE $API/gamification/admin/milestones/$MSA -H "$(H $AA)")" 200
check "the student's milestone record is kept" "$($PSQL "select count(*) from student_milestones where milestone_id='$MSA' and student_id='$STA'")" 1
check "a deleted milestone cannot be claimed" "$(code -X POST $API/student-portal/milestones/$SMA/claim -H "$(H $SA)")" 404
check "refused claim left it unclaimed" "$($PSQL "select is_claimed from student_milestones where id='$SMA'")" f
check "admin B cannot delete A's prize" "$(code -X DELETE $API/gamification/admin/store-items/$ITA -H "$(H $AB)")" 404

# --- New mosques start with ready defaults ---
MC=$(cd "$(dirname "$0")/../../apps/api" && node dist/create-mosque.js "Mosque C" | tail -n1 | jq -r .id)
check "mosque C created with an invite code" "$($PSQL "select length(code) from mosque where id='$MC'")" 6
check "mosque C defaults marked as applied" "$($PSQL "select defaults_applied_at is not null from mosque where id='$MC'")" t
check "mosque C has every point rule" "$($PSQL "select count(*) from point_rule where mosque_id='$MC'")" "$($PSQL "select count(*) from point_rule where mosque_id='$MA'")"
check "mosque C has a starter store (no shield)" "$($PSQL "select count(*) from store_item where mosque_id='$MC' and is_active")|$($PSQL "select count(*) from store_item where mosque_id='$MC' and type='STREAK_SHIELD'")" "3|0"
$PSQL "insert into \"user\"(email,password,full_name,phone_number,role,mosque_id)
  select 'adminc@halaqat.test', password, 'Admin C', '0999000005', 'ADMIN', '$MC' from \"user\" where email='admin@halaqat.test'" >/dev/null
AC=$(login adminc@halaqat.test)
check "admin C sees the platform quests" "$(curl -s $API/gamification/admin/quests -H "$(H $AC)" | jq '[.[]|select(.mosqueId==null)]|length')" "$($PSQL "select count(*) from quest where mosque_id is null")"
check "admin C sees the starter store" "$(curl -s $API/gamification/admin/store-items -H "$(H $AC)" | jq length)" 3
check "admin C sees its point rules" "$(curl -s $API/points/rules -H "$(H $AC)" | jq length)" "$($PSQL "select count(*) from point_rule where mosque_id='$MC'")"
check "demo mosque defaults applied once" "$($PSQL "select defaults_applied_at is not null from mosque where id='$MA'")" t
check "platform quests are not duplicated" "$($PSQL "select count(*) - count(distinct title) from quest where mosque_id is null")" 0
# A platform quest made by hand under another id is kept, not copied again
check "platform quest moved to a hand-made id" "$($PSQL "with moved as (update quest set id=uuid_generate_v4() where id='95555555-5555-4555-a555-555555555555' returning 1) select count(*) from moved")" 1
check "mosque D created" "$(cd "$(dirname "$0")/../../apps/api" && node dist/create-mosque.js "Mosque D" | tail -n1 | jq -r .name)" "Mosque D"
# A new mosque can get its first admin from ADMIN_* variables (how a real server starts)
ME=$(cd "$(dirname "$0")/../../apps/api" && ADMIN_EMAIL=Admin.E@halaqat.test ADMIN_NAME="Admin E" ADMIN_PHONE=0999000111 ADMIN_PASSWORD=first-admin-pass node dist/create-mosque.js "Mosque E" | tail -n1)
check "mosque E created with its first admin (email kept in lower case)" "$(echo "$ME" | jq -r '.name+"|"+.adminEmail')" "Mosque E|admin.e@halaqat.test"
AE=$(curl -s -X POST $API/auth/login -H "$J" -d '{"email":"Admin.E@halaqat.test","password":"first-admin-pass"}' | jq -r .accessToken)
check "the first admin logs in as the admin of mosque E" "$(curl -s $API/auth/profile -H "$(H $AE)" | jq -r '.user.role+"|"+.user.mosqueId')" "ADMIN|$(echo "$ME" | jq -r .id)"
check "an email logs in in any letter case" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/auth/login -H "$J" -d '{"email":"ADMIN.e@HALAQAT.test","password":"first-admin-pass"}')" 200
check "a taken admin email (any case) makes no mosque" "$(cd "$(dirname "$0")/../../apps/api" && ADMIN_EMAIL=ADMIN.E@halaqat.test ADMIN_NAME="Admin E" ADMIN_PHONE=0999000111 ADMIN_PASSWORD=first-admin-pass node dist/create-mosque.js "Mosque F" >/dev/null 2>&1; echo $?)|$($PSQL "select count(*) from mosque where name='Mosque F'")" "1|0"
check "an admin email login would refuse is refused" "$(cd "$(dirname "$0")/../../apps/api" && ADMIN_EMAIL=admin@mosque.x ADMIN_NAME="Admin H" ADMIN_PHONE=0999000111 ADMIN_PASSWORD=first-admin-pass node dist/create-mosque.js "Mosque H" >/dev/null 2>&1; echo $?)|$($PSQL "select count(*) from mosque where name='Mosque H'")" "1|0"
check "a short admin password is refused" "$(cd "$(dirname "$0")/../../apps/api" && ADMIN_EMAIL=g@halaqat.test ADMIN_NAME="Admin G" ADMIN_PHONE=0999000111 ADMIN_PASSWORD=short node dist/create-mosque.js "Mosque G" >/dev/null 2>&1; echo $?)|$($PSQL "select count(*) from mosque where name='Mosque G'")" "1|0"
check "a first admin with no phone is refused" "$(cd "$(dirname "$0")/../../apps/api" && ADMIN_EMAIL=h@halaqat.test ADMIN_NAME="Admin H" ADMIN_PASSWORD=first-admin-pass node dist/create-mosque.js "Mosque H" >/dev/null 2>&1; echo $?)|$($PSQL "select count(*) from mosque where name='Mosque H'")" "1|0"
# An admin can't give a user an email another account has in another letter case
EU=$($PSQL "select id from \"user\" where email='teacher2@halaqat.test'")
check "changing an email to one taken in another case -> 409" "$(code -X PATCH $API/users/$EU -H "$(H $AA)" -H "$J" -d '{"email":"Teacher@Halaqat.test"}')" 409
check "the user's own email in another case is accepted and kept in lower case" "$(code -X PATCH $API/users/$EU -H "$(H $AA)" -H "$J" -d '{"email":"Teacher2@Halaqat.TEST"}')|$($PSQL "select email from \"user\" where id='$EU'")" "200|teacher2@halaqat.test"
check "hand-made platform quest not duplicated" "$($PSQL "select count(*) from quest where mosque_id is null and title='مراجعة المحفوظ'")" 1

# --- Importing a class list (Excel or CSV) with the guardians' details ---
CSV64=$(printf 'اسم الطالب,اسم ولي الأمر,هاتف ولي الأمر\nطالب مستورد,ولي أمر,0999 123 456\nب,x,1\nطالب تاني,,ليس رقماً\n' | base64 -w0)
PV=$(curl -s -X POST $API/students/import-preview -H "$(H $AA)" -H "$J" -d "{\"fileName\":\"list.csv\",\"contentBase64\":\"$CSV64\"}")
check "a CSV class list is read by its column titles" "$(echo "$PV" | jq -c '[.rows[0].name,.rows[0].guardianPhone,(.rows|length),.skipped[0].line,.droppedPhones[0]]')" '["طالب مستورد","0999 123 456",2,3,4]'
XLSX64=$(cd "$(dirname "$0")/../../apps/api" && node -e 'const E=require("exceljs");const w=new E.Workbook();const s=w.addWorksheet("s");s.addRow(["name","guardian name","guardian phone"]);s.addRow(["Excel Student","Excel Parent","0999000444"]);w.xlsx.writeBuffer().then(b=>process.stdout.write(Buffer.from(b).toString("base64")))')
check "an Excel class list is read too" "$(curl -s -X POST $API/students/import-preview -H "$(H $AA)" -H "$J" -d "{\"fileName\":\"list.xlsx\",\"contentBase64\":\"$XLSX64\"}" | jq -c '.rows[0]')" '{"name":"Excel Student","guardianName":"Excel Parent","guardianPhone":"0999000444"}'
check "a file that isn't Excel or CSV is refused" "$(code -X POST $API/students/import-preview -H "$(H $AA)" -H "$J" -d '{"fileName":"list.pdf","contentBase64":"aGVsbG8="}')|$(code -X POST $API/students/import-preview -H "$(H $AA)" -H "$J" -d '{"fileName":"list.xlsx","contentBase64":"aGVsbG8="}')" "400|400"
check "only an admin can read a class list" "$(code -X POST $API/students/import-preview -H "$(H $TA)" -H "$J" -d "{\"fileName\":\"list.csv\",\"contentBase64\":\"$CSV64\"}")" 403
IMP=$(curl -s -X POST $API/students/bulk -H "$(H $AA)" -H "$J" -d "{\"circleId\":\"$CA\",\"students\":[{\"name\":\"طالب مستورد\",\"guardianName\":\"ولي أمر\",\"guardianPhone\":\"0999 123 456\"},{\"name\":\"طالب تاني\"}]}")
IMPID=$(echo "$IMP" | jq -r '.created[0].id')
check "importing saves the students with their guardians and gives each a password once" "$(echo "$IMP" | jq -r '"\(.count)|\(.created[0].rawPassword|length > 0)|\(.created[0].username|length > 0)"')|$($PSQL "select guardian_name||'|'||guardian_phone||'|'||circle_id from student where id='$IMPID'")" "2|true|true|ولي أمر|0999 123 456|$CA"
check "an import with a bad phone or another mosque's circle is refused" "$(code -X POST $API/students/bulk -H "$(H $AA)" -H "$J" -d "{\"circleId\":\"$CA\",\"students\":[{\"name\":\"طالب\",\"guardianPhone\":\"abc\"}]}")|$(code -X POST $API/students/bulk -H "$(H $AB)" -H "$J" -d "{\"circleId\":\"$CA\",\"students\":[{\"name\":\"طالب\"}]}")" "400|404"
SAME=$(printf '{"name":"محمد"},%.0s' $(seq 1 40)); SAME="[${SAME%,}]"
check "a list with many students of the same name gets each a different username" "$(curl -s -X POST $API/students/bulk -H "$(H $AA)" -H "$J" -d "{\"circleId\":\"$CA\",\"students\":$SAME}" | jq '[.count, (.created|map(.username)|unique|length)]|tostring' -r)" "[40,40]"
check "a bare list of names is refused (one shape: students with their details)" "$(code -X POST $API/students/bulk -H "$(H $AA)" -H "$J" -d "{\"circleId\":\"$CA\",\"names\":[\"طالب بالاسم\"]}")" 400
check "a new student's answer never holds the password hash" "$(echo "$IMP" | jq -r '.created[0] | has("passwordHash")')|$(curl -s -X POST $API/students -H "$(H $AA)" -H "$J" -d "{\"name\":\"طالب بلا بصمة\",\"circleId\":\"$CA\"}" | jq -r 'has("passwordHash")')" "false|false"

# --- Memorization plan: next lesson and due review, per student and per circle ---
STC=$($PSQL "select circle_id from student where id='$STA'")
PLAN='{"direction":"backward","startPage":604,"targetPage":582,"newPages":1,"reviewPages":2,"studyDays":[6,0,1,2,3,4]}'
check "the teacher sets a plan for a student in their circle" "$(curl -s -X PUT $API/plans/student/$STA -H "$(H $TA)" -H "$J" -d "$PLAN" | jq -r '"\(.plan.direction)|\(.plan.startPage)|\(.plan.newPages)|\(.progress.total)"')" "backward|604|1|23"
check "the plan is saved in the student's mosque, once" "$($PSQL "select mosque_id||'|'||count(*) over () from memorization_plan where student_id='$STA' and deleted_at is null")" "$MA|1"
NL=$($PSQL "select max(p) from generate_series(582,604) p where p not in (select page_number from recitation where student_id='$STA' and type='NEW_LESSON' and quality<>'POOR')")
check "the next lesson is the first page of the plan not memorized yet" "$(curl -s $API/plans/student/$STA -H "$(H $TA)" | jq -c '.nextLesson.pages')" "[$NL]"
check "a target behind the start, an amount other than half a page or whole pages, and a bad day are refused" "$(code -X PUT $API/plans/student/$STA -H "$(H $TA)" -H "$J" -d '{"direction":"backward","startPage":580,"targetPage":600,"newPages":1,"reviewPages":2,"studyDays":[1]}')|$(code -X PUT $API/plans/student/$STA -H "$(H $TA)" -H "$J" -d '{"direction":"forward","startPage":1,"newPages":1.5,"reviewPages":2,"studyDays":[1]}')|$(code -X PUT $API/plans/student/$STA -H "$(H $TA)" -H "$J" -d '{"direction":"forward","startPage":1,"newPages":1,"reviewPages":2,"studyDays":[7]}')" "400|400|400"
check "another mosque's admin can't read or set the plan" "$(code $API/plans/student/$STA -H "$(H $AB)")|$(code -X PUT $API/plans/student/$STA -H "$(H $AB)" -H "$J" -d "$PLAN")" "404|404"
check "a teacher of another circle can't read or set the plan" "$(code $API/plans/student/$STA -H "$(H $T2)")|$(code -X PUT $API/plans/student/$STA -H "$(H $T2)" -H "$J" -d "$PLAN")" "403|403"
check "a supervisor reads the plan but can't change it" "$(code $API/plans/student/$STA -H "$(H $SUP)")|$(code -X PUT $API/plans/student/$STA -H "$(H $SUP)" -H "$J" -d "$PLAN")" "200|403"
check "the circle's list gives the student's next lesson" "$(curl -s $API/plans/circle/$STC -H "$(H $TA)" | jq -c --arg id "$STA" '.[$id].nextLesson.pages')|$(code $API/plans/circle/$STC -H "$(H $AB)")|$(code $API/plans/circle/$STC -H "$(H $T2)")" "[$NL]|404|403"
check "the student sees their own plan, and student B doesn't see A's" "$(curl -s $API/student-portal/plan -H "$(H $SA)" | jq -r '.plan.studentId')|$(curl -s $API/student-portal/plan -H "$(H $SB)" | jq -r --arg id "$STA" '(.plan.studentId // "none") != $id')" "$STA|true"
PLAN2='{"direction":"backward","startPage":604,"targetPage":582,"newPages":2,"reviewPages":3,"studyDays":[6,0,1,2,3,4]}'
curl -s -o /dev/null -X PUT $API/plans/student/$STA -H "$(H $TA)" -H "$J" -d "$PLAN"
curl -s -o /dev/null -X PUT $API/plans/student/$STA -H "$(H $TA)" -H "$J" -d "$PLAN2"
check "changing a plan keeps the old one as an earlier version; saving the same plan adds none" "$($PSQL "select string_agg(version||':'||new_pages||':'||(deleted_at is null), ',' order by version) from memorization_plan where student_id='$STA'" | sed -E 's/^.*,([0-9]+:[0-9.]+:(true|false)),([0-9]+:[0-9.]+:(true|false))$/\1,\3/')" "$($PSQL "select max(version)-1 from memorization_plan where student_id='$STA'"):1.0:false,$($PSQL "select max(version) from memorization_plan where student_id='$STA'"):2.0:true"
check "removing a plan works once, then it's gone" "$(code -X DELETE $API/plans/student/$STA -H "$(H $TA)")|$(code -X DELETE $API/plans/student/$STA -H "$(H $TA)")|$(curl -s $API/plans/student/$STA -H "$(H $TA)" | jq -r .plan)" "204|404|null"
check "setting a plan again after removing it works" "$(code -X PUT $API/plans/student/$STA -H "$(H $AA)" -H "$J" -d "$PLAN")" 200
MNAME=$($PSQL "select name from mosque where id='$MA'")
check "the admin sets the recall aim; a teacher can't; out of range is refused" "$(code -X PATCH $API/mosques/my-mosque -H "$(H $AA)" -H "$J" -d "{\"name\":\"$MNAME\",\"recallAim\":95}")|$(code -X PATCH $API/mosques/my-mosque -H "$(H $TA)" -H "$J" -d "{\"name\":\"$MNAME\",\"recallAim\":80}")|$(code -X PATCH $API/mosques/my-mosque -H "$(H $AA)" -H "$J" -d "{\"name\":\"$MNAME\",\"recallAim\":99}")|$(code -X PATCH $API/mosques/my-mosque -H "$(H $AA)" -H "$J" -d "{\"name\":\"$MNAME\",\"recallAim\":60}")" "200|403|400|400"
check "mosque A keeps 95, mosque B keeps the default 90" "$($PSQL "select recall_aim from mosque where id='$MA'")|$($PSQL "select recall_aim from mosque where id='$MB'")" "95|90"
check "the plan still opens with the new aim" "$(code $API/plans/student/$STA -H "$(H $TA)")" 200
curl -s -o /dev/null -X PATCH $API/mosques/my-mosque -H "$(H $AA)" -H "$J" -d "{\"name\":\"$MNAME\",\"recallAim\":90}"

# --- Parent report: a secret link and a 6-digit code ---
PA=$(curl -s -X POST $API/parent-access/student/$STA -H "$(H $TA)")
PTOK=$(echo "$PA" | jq -r .token); PCODE=$(echo "$PA" | jq -r .code)
check "the teacher makes a parent link with a 6-digit code" "$([ ${#PTOK} = 43 ] && echo "$PCODE" | grep -Eq '^[0-9]{6}$' && echo ok)|$($PSQL "select mosque_id||'|'||count(*) over () from parent_access where student_id='$STA' and deleted_at is null")" "ok|$MA|1"
check "the link alone, a wrong code or a bad token doesn't open the report" "$(code -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\"}")|$(code -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"code\":\"000000\"}")|$(code -X POST $API/parent/report -H "$J" -d '{"token":"nope","code":"123456"}')" "401|401|404"
REP=$(curl -s -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"code\":\"$PCODE\"}")
check "the right code opens the report, with the student, the plan and a key for this device" "$(echo "$REP" | jq -r '"\(.report.studentName|length > 0)|\(.report.plan|has("nextLesson"))|\(.report.attendance.lastFourWeeks|has("present"))|\(.remember|length > 10)"')" "true|true|true|true"
PREM=$(echo "$REP" | jq -r .remember)
check "the report gives the week in a few words: days kept of the goal and one step" "$(echo "$REP" | jq -r '"\(.report.week.kept <= .report.week.goal)|\(.report.week.step.kind | test("^(REVIEW_JUZ|COME_MORE|KEEP_GOING)$"))"')" "true|true"
check "the device key opens it again without the code" "$(code -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"remember\":\"$PREM\"}")" 200
for _ in 1 2 3 4 5; do curl -s -o /dev/null -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"code\":\"000000\"}"; done
check "five wrong codes lock the link, even for the right code; a remembered device still gets in" "$(code -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"code\":\"$PCODE\"}")|$(code -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"remember\":\"$PREM\"}")" "429|200"
check "the teacher's note for the parents shows on the report" "$(code -X PUT $API/parent-access/student/$STA/note -H "$(H $TA)" -H "$J" -d '{"note":"  ماشاء الله، التزام ممتاز  "}')|$(curl -s -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"remember\":\"$PREM\"}" | jq -r .report.teacherNote)" "204|ماشاء الله، التزام ممتاز"
check "another mosque's admin can't see, make, stop or annotate the link" "$(code $API/parent-access/student/$STA -H "$(H $AB)")|$(code -X POST $API/parent-access/student/$STA -H "$(H $AB)")|$(code -X DELETE $API/parent-access/student/$STA -H "$(H $AB)")|$(code -X PUT $API/parent-access/student/$STA/note -H "$(H $AB)" -H "$J" -d '{"note":"x"}')" "404|404|404|404"
check "a teacher of another circle can't see or make the link; a supervisor sees it but can't make one" "$(code $API/parent-access/student/$STA -H "$(H $T2)")|$(code -X POST $API/parent-access/student/$STA -H "$(H $T2)")|$(code $API/parent-access/student/$STA -H "$(H $SUP)")|$(code -X POST $API/parent-access/student/$STA -H "$(H $SUP)")" "403|403|200|403"
check "staff see the link (not the code) and the guardian's WhatsApp number when there is one" "$(curl -s $API/parent-access/student/$STA -H "$(H $AA)" | jq -r '"\(.token == "'"$PTOK"'")|\(has("code"))"')" "true|false"
check "a remembered device keeps its key rather than getting a newer one" "$(curl -s -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"remember\":\"$PREM\"}" | jq -r .remember)" "$PREM"
curl -s -o /dev/null -X DELETE $API/parent-access/student/$STA -H "$(H $TA)"
NEW=$(curl -s -X POST $API/parent-access/student/$STA -H "$(H $AA)")
check "a new link (also after stopping one) stops the old one and its remembered devices, and keeps the note" "$(code -X POST $API/parent/report -H "$J" -d "{\"token\":\"$PTOK\",\"remember\":\"$PREM\"}")|$(curl -s -X POST $API/parent/report -H "$J" -d "{\"token\":\"$(echo "$NEW" | jq -r .token)\",\"code\":\"$(echo "$NEW" | jq -r .code)\"}" | jq -r .report.teacherNote)" "404|ماشاء الله، التزام ممتاز"
check "stopping the link works once" "$(code -X DELETE $API/parent-access/student/$STA -H "$(H $TA)")|$(code -X DELETE $API/parent-access/student/$STA -H "$(H $TA)")" "204|404"
check "imported students come with their parents' links and codes for the cards" "$(curl -s -X POST $API/students/bulk -H "$(H $AA)" -H "$J" -d "{\"circleId\":\"$CA\",\"students\":[{\"name\":\"طالب مع أهله\"}]}" | jq -r '.created[0] | "\(.parentToken|length)|\(.parentCode|test("^[0-9]{6}$"))"')" "43|true"
DEMO_TOK=$($PSQL "select token from parent_access where student_id='f6666666-6666-4666-a666-666666666666' and deleted_at is null")
check "demo students have parent links that open with the demo code" "$(code -X POST $API/parent/report -H "$J" -d "{\"token\":\"$DEMO_TOK\",\"code\":\"123456\"}")" 200

# --- A mosque signs up from the web and waits for the platform owner (admin A here) ---
MRQ='{"mosqueName":"مسجد الطلب","adminName":"Admin R","email":"Admin.R@halaqat.test","phoneNumber":"0999000222","password":"request-pass-1"}'
RQ=$(curl -s -X POST $API/mosque-requests -H "$J" -d "$MRQ")
check "a mosque request is saved as waiting, with no login yet" "$(echo "$RQ" | jq -c .)|$(code -X POST $API/auth/login -H "$J" -d '{"email":"admin.r@halaqat.test","password":"request-pass-1"}')" '{"status":"pending"}|401'
RQID=$($PSQL "select id from mosque_request where email='admin.r@halaqat.test'")
check "the same email asking again while waiting saves nothing more" "$(curl -s -X POST $API/mosque-requests -H "$J" -d "$MRQ" | jq -r .status)|$($PSQL "select count(*) from mosque_request where email='admin.r@halaqat.test'")" "pending|1"
check "an email that already has an account gets the same answer, and nothing is saved" "$(curl -s -X POST $API/mosque-requests -H "$J" -d '{"mosqueName":"x mosque","adminName":"Admin X","email":"ADMIN@halaqat.test","phoneNumber":"0999000222","password":"request-pass-1"}' | jq -r .status)|$($PSQL "select count(*) from mosque_request where email='admin@halaqat.test'")" "pending|0"
check "a request with only spaces for a name, or no digits for a phone, is refused" "$(code -X POST $API/mosque-requests -H "$J" -d '{"mosqueName":"x mosque","adminName":"   ","email":"x2@halaqat.test","phoneNumber":"0999000222","password":"request-pass-1"}')|$(code -X POST $API/mosque-requests -H "$J" -d '{"mosqueName":"x mosque","adminName":"Admin X","email":"x3@halaqat.test","phoneNumber":"( )","password":"request-pass-1"}')" "400|400"
check "a request needs a real password and phone" "$(code -X POST $API/mosque-requests -H "$J" -d '{"mosqueName":"x mosque","adminName":"Admin X","email":"x1@halaqat.test","phoneNumber":"abc","password":"short"}')" 400
check "a mosque admin who isn't the platform owner can't see or approve requests" "$(code $API/mosque-requests -H "$(H $AB)")|$(code -X POST $API/mosque-requests/$RQID/approve -H "$(H $AB)")" "403|403"
check "the platform owner sees the waiting request, without its password" "$(curl -s $API/mosque-requests -H "$(H $AA)" | jq -r --arg id "$RQID" '.[]|select(.id==$id)|"\(.status)|\(has("passwordHash"))"')" "pending|false"
check "the profile tells the platform owner apart, and never holds the password hash" "$(curl -s $API/auth/profile -H "$(H $AA)" | jq -c '[.user.isPlatformOwner, (.user|has("password"))]')|$(curl -s $API/auth/profile -H "$(H $AB)" | jq .user.isPlatformOwner)" "[true,false]|false"
check "no one can make themselves platform owner through the API" "$(code -X PATCH $API/users/$($PSQL "select id from \"user\" where email='adminb@halaqat.test'") -H "$(H $AB)" -H "$J" -d '{"isPlatformOwner":true}')|$($PSQL "select is_platform_owner from \"user\" where email='adminb@halaqat.test'")" "400|f"
check "approving makes the mosque" "$(curl -s -X POST $API/mosque-requests/$RQID/approve -H "$(H $AA)" | jq -r .status)" approved
MR=$($PSQL "select mosque_id from mosque_request where id='$RQID'")
check "the new mosque has its name, starter settings and one admin" "$($PSQL "select name from mosque where id='$MR'")|$($PSQL "select count(*) from store_item where mosque_id='$MR'")|$($PSQL "select role||'|'||email from \"user\" where mosque_id='$MR'")" "مسجد الطلب|3|ADMIN|admin.r@halaqat.test"
check "the new admin logs in with the password from the request" "$(code -X POST $API/auth/login -H "$J" -d '{"email":"Admin.R@halaqat.test","password":"request-pass-1"}')" 200
check "the request no longer keeps the password" "$($PSQL "select password_hash is null from mosque_request where id='$RQID'")" t
check "a decided request can't be approved or rejected again" "$(code -X POST $API/mosque-requests/$RQID/approve -H "$(H $AA)")|$(code -X POST $API/mosque-requests/$RQID/reject -H "$(H $AA)")" "400|400"
curl -s -o /dev/null -X POST $API/mosque-requests -H "$J" -d '{"mosqueName":"مسجد مرفوض","adminName":"Admin S","email":"s@halaqat.test","phoneNumber":"0999000333","password":"request-pass-2"}'
RQ2=$($PSQL "select id from mosque_request where email='s@halaqat.test'")
check "rejecting makes no mosque and drops the password" "$(curl -s -X POST $API/mosque-requests/$RQ2/reject -H "$(H $AA)" | jq -r .status)|$($PSQL "select count(*) from mosque where name='مسجد مرفوض'")|$($PSQL "select password_hash is null from mosque_request where id='$RQ2'")" "rejected|0|t"
check "an unknown request is not found" "$(code -X POST $API/mosque-requests/00000000-0000-4000-8000-000000000000/approve -H "$(H $AA)")" 404

# --- Demo data: four weeks of history and a second demo mosque ---
M2=00000000-0000-4000-a000-000000000002
check "demo mosque has four weeks of closed sessions" "$($PSQL "select count(distinct date) >= 20 from session where mosque_id='$MA' and status='CLOSED'")" t
check "demo totals follow the point log" "$($PSQL "select count(*) from student s where mosque_id='$M2' and total_points <> (select coalesce(sum(amount),0) from point_transaction p where p.student_id=s.id)")" 0
check "demo students have league weeks" "$($PSQL "select count(distinct week_start) >= 4 from student_league where mosque_id='$M2'")" t
A2=$(login admin2@halaqat.test)
check "second demo mosque admin logs in" "$([ -n "$A2" ] && [ "$A2" != null ] && echo ok)" ok
check "second demo mosque admin sees only its 4 students" "$(curl -s "$API/students?limit=50" -H "$(H $A2)" | jq -r '[.data[].mosqueId]|(unique|length|tostring)+"|"+(length|tostring)')" "1|4"
check "second demo mosque admin cannot read the first mosque's circle" "$(code $API/circles/$CA -H "$(H $A2)")" 404

# --- Error responses: one shape, Arabic message, request id ---
E=$(curl -s $API/circles/$CA -H "$(H $A2)")
check "404 has a code and an Arabic message" "$(echo "$E" | jq -r '.code+"|"+(.messageAr|length>0|tostring)')" "NOT_FOUND|true"
check "error carries a request id" "$(echo "$E" | jq -r '.requestId|length>=8')" true
check "safe x-request-id is echoed back" "$(curl -s -o /dev/null -D - $API/circles/$CA -H "$(H $A2)" -H 'x-request-id: test-req-0001' | tr -d '\r' | awk -F': ' 'tolower($1)=="x-request-id"{print $2}')" "test-req-0001"
check "unsafe x-request-id is replaced" "$(curl -s -o /dev/null -D - $API/circles/$CA -H "$(H $A2)" -H 'x-request-id: bad id;drop' | tr -d '\r' | awk -F': ' 'tolower($1)=="x-request-id"{print ($2=="bad id;drop")?"kept":"replaced"}')" replaced
V=$(curl -s -X POST $API/auth/login -H "$J" -d '{"email":"x@y.z","password":"password123","isAdmin":true}')
check "unknown field is a validation error with details" "$(echo "$V" | jq -r '.statusCode|tostring' )|$(echo "$V" | jq -r '.code')|$(echo "$V" | jq -r '.details|length>0')" "400|VALIDATION_FAILED|true"

# --- A teacher signs up with the mosque's code, then changes their name and password ---
MCODE=$($PSQL "select code from mosque where id='$MA'")
REG=$(curl -s -X POST $API/auth/register -H "$J" -d "{\"email\":\"newteacher@halaqat.test\",\"password\":\"secret123\",\"fullName\":\"معلم جديد\",\"phoneNumber\":\"0999 222 333\",\"inviteCode\":\"$MCODE\"}")
NT=$(echo "$REG" | jq -r .accessToken)
check "a teacher who signs up with the mosque's code is a teacher of that mosque, signed in at once" "$(echo "$REG" | jq -r '.user.role')|$($PSQL "select mosque_id from \"user\" where email='newteacher@halaqat.test'")|$(curl -s $API/auth/profile -H "$(H $NT)" | jq -r .user.email)" "TEACHER|$MA|newteacher@halaqat.test"
check "a wrong code signs up no one, and the answer never holds the password" "$(code -X POST $API/auth/register -H "$J" -d '{"email":"nobody@halaqat.test","password":"secret123","fullName":"أحد","phoneNumber":"0999000000","inviteCode":"ZZZZZZ"}')|$(echo "$REG" | jq '.user | has("password")')" "404|false"
check "a teacher changes their own name and phone" "$(curl -s -X PATCH $API/auth/profile -H "$(H $NT)" -H "$J" -d '{"fullName":"معلم مجدد","phoneNumber":"0999 444 555"}' >/dev/null; $PSQL "select full_name||'|'||phone_number from \"user\" where email='newteacher@halaqat.test'")" "معلم مجدد|0999 444 555"
check "changing the password needs the current one, and the new one signs in" "$(code -X POST $API/auth/change-password -H "$(H $NT)" -H "$J" -d '{"currentPassword":"wrong-one","newPassword":"newsecret456"}')|$(code -X POST $API/auth/change-password -H "$(H $NT)" -H "$J" -d '{"currentPassword":"secret123","newPassword":"newsecret456"}')|$(code -X POST $API/auth/login -H "$J" -d '{"email":"newteacher@halaqat.test","password":"newsecret456"}')" "400|200|200"

# --- Teacher figures for the admin and supervisor: this mosque's teachers only ---
check "the teacher figures list this mosque's teachers and none of another's" "$(curl -s $API/analytics/teachers -H "$(H $AA)" | jq -r --arg t $TCH '[.data[].teacherId] | index($t) != null')|$(curl -s $API/analytics/teachers -H "$(H $AB)" | jq -r --arg t $TCH '[.data[].teacherId] | index($t) == null')|$(code $API/analytics/teachers -H "$(H $TA)")" "true|true|403"

# --- HTTP hardening: security headers, CORS, login limit (kept last: it uses up the login limit) ---
HDR=$(curl -s -o /dev/null -D - $API/circles/$CA -H "$(H $A2)" | tr -d '\r' | tr 'A-Z' 'a-z')
check "security headers are set (helmet)" "$(echo "$HDR" | grep -c '^x-content-type-options: nosniff')|$(echo "$HDR" | grep -c '^x-powered-by')" "1|0"
check "CORS allows the web app" "$(curl -s -o /dev/null -D - -X OPTIONS $API/auth/login -H 'Origin: http://localhost:3000' -H 'Access-Control-Request-Method: POST' | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2}')" "http://localhost:3000"
check "CORS refuses another site" "$(curl -s -o /dev/null -D - -X OPTIONS $API/auth/login -H 'Origin: https://evil.example' -H 'Access-Control-Request-Method: POST' | tr -d '\r' | grep -ci '^access-control-allow-origin')" 0
if [ -n "${LOGIN_THROTTLE_LIMIT:-}" ]; then
  LIM=$LOGIN_THROTTLE_LIMIT
  LH=$(curl -s -o /dev/null -D - -X POST $API/auth/student/login -H "$J" -d '{"username":"nobody","password":"wrong-pass"}' | tr -d '\r' | tr 'A-Z' 'a-z')
  check "student login carries both limits (per account, per address)" "$(echo "$LH" | awk -F': ' '$1=="x-ratelimit-limit"{a=$2} $1=="x-ratelimit-limit-address"{b=$2} END{print a"|"b}')" "$LIM|$((LIM * 50))"
  check "staff login allows fewer tries per address" "$(curl -s -o /dev/null -D - -X POST $API/auth/login -H "$J" -d '{"email":"nobody2@halaqat.test","password":"wrong-pass"}' | tr -d '\r' | awk -F': ' 'tolower($1)=="x-ratelimit-limit-address"{print $2}')" "$((LIM * 10))"
  check "other routes have no rate limit" "$(curl -s -o /dev/null -D - $API/circles/$CA -H "$(H $A2)" | tr -d '\r' | grep -ci '^x-ratelimit-limit')" 0
  for _ in $(seq 1 "$LIM"); do curl -s -o /dev/null -X POST $API/auth/login -H "$J" -d '{"email":"nobody@halaqat.test","password":"wrong-pass"}'; done
  TL=$(curl -s -X POST $API/auth/login -H "$J" -d '{"email":"NoBody@halaqat.test","password":"wrong-pass"}')
  check "too many tries on one account -> 429 with an Arabic message" "$(echo "$TL" | jq -r '(.statusCode|tostring)+"|"+.code+"|"+.messageAr')" "429|TOO_MANY_REQUESTS|محاولات كثيرة، انتظر دقيقة ثم حاول مرة أخرى."
  check "another account still logs in from the same address" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $API/auth/login -H "$J" -d '{"email":"admin@halaqat.test","password":"password123"}')" 200
else
  echo "SKIP  login limit checks (set LOGIN_THROTTLE_LIMIT, as run-all.sh does)"
fi

echo "RESULT: $pass passed, $fail failed"

exit $(( fail > 0 ))
