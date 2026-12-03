# New Supabase project — run these in the SQL Editor, in this order
Project: https://fxdyjlfplvxkjlfmlclo.supabase.co  (config lives in config.js)

1. 00-base.sql            (NEW — profiles, messages, blocks, reports, clans, login_log, admin helpers, chat-media bucket)
2. setup.sql
3. features.sql
4. suggestions.sql
5. fix-follows-dms.sql    (follows, challenges, dm_messages)
6. challenges.sql
7. profile-social.sql
8. profile-images-nolimit.sql
9. ban-reason.sql
10. batch4.sql
11. batch5.sql
12. batch6.sql
13. badges-v2.sql
14. challenge-badges.sql
15. update-nov.sql
16. background-storage.sql
17. fix-login-log.sql   (only if Admin → Credentials says "login_log.password does not exist")
18. fix-signup.sql      (run if signup says "Database error saving new user")
19. fix-profiles.sql    (removes the username CHECK rule that rejects names like ".")

Also: Authentication → Providers → Email → turn OFF "Confirm email".
Then sign up on the site and run (with your username):
  update public.profiles set is_admin = true where lower(username) = lower('cas');
