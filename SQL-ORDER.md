# New Supabase project — run these in the SQL Editor, in this order
Project: https://fxdyjlfplvxkjlfmlclo.supabase.co  (config lives in config.js)

1. supabase/00-base.sql            (NEW — profiles, messages, blocks, reports, clans, login_log, admin helpers, chat-media bucket)
2. supabase/setup.sql
3. supabase/features.sql
4. supabase/suggestions.sql
5. supabase/fix-follows-dms.sql    (follows, challenges, dm_messages)
6. supabase/challenges.sql
7. supabase/profile-social.sql
8. supabase/profile-images-nolimit.sql
9. supabase/ban-reason.sql
10. supabase/batch4.sql
11. supabase/batch5.sql
12. supabase/batch6.sql
13. supabase/badges-v2.sql
14. supabase/challenge-badges.sql
15. supabase/update-nov.sql
16. supabase/background-storage.sql
17. supabase/fix-login-log.sql   (only if Admin → Credentials says "login_log.password does not exist")
18. supabase/fix-signup.sql      (run if signup says "Database error saving new user")
19. supabase/fix-profiles.sql    (removes the username CHECK rule that rejects names like ".")
20. supabase/staff-roles.sql     (moderator vs admin permissions; mutes / banned words for staff)

Also: Authentication → Providers → Email → turn OFF "Confirm email".
Then sign up on the site and run (with your username):
  update public.profiles set is_admin = true where lower(username) = lower('cas');
