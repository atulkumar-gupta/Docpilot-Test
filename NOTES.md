Project Notes



1\. What I completed



Part A – Bug Fixes

\- Fixed zero-credit tool access.

\- Fixed expired weekly plan access.

\- Fixed duplicate payment webhook processing.

\- Fixed job history pagination.

\- Fixed dashboard credit refresh after tool execution.



Part B – Referral System

\- Added a unique 6-character referral code for every user.

\- Added referral code to the `/api/me` response.

\- Added support for `referralCode` and legacy `ref` during signup.

\- Added 5 bonus credits for a valid referral.

\- Limited referrer rewards to 20 successful referrals.

\- Added referral code display and Copy button on the dashboard.

\- Added tests for referral behavior.

Part C – Security Fixes

\- Fixed file ownership validation so users cannot access another user's files.

\- Added webhook status validation.

\- Added validation for webhook user, pack, and payment ID.

\- Preserved duplicate webhook protection.

Part D – Code Review

\- Reviewed the Kotlin ride acceptance logic.

\- Identified parsing and division-by-zero problems.

\- Reviewed Flutter and Firestore listing code.

\- Suggested safe parsing and a gradual database migration plan.

Part E – Production Incident

\- Identified the Firestore security rule change that blocked users from reading their own bookings.

\- Suggested corrected security rules.

\- Prepared incident response, testing, customer communication, and prevention steps.

2\. Referral abuse thoughts



Possible abuse cases and protections:



1.Creating multiple accounts: A person may create several accounts to earn referral credits. In the future, I would add email or phone verification and rate limits.

2.Guessing referral codes:\*\* Someone may try random codes. The server should validate every code and reject invalid codes.

3.Self-referrals:A user may try to use their own referral code. The server should prevent referrals where the referrer and new user are the same.

4.Repeated referrals: A user may try to claim referral credits more than once. Referral rewards should be processed only during signup.

5.Referral limit abuse: A referrer may try to earn more than 20 rewards. The server should enforce the limit on the backend.

6.Automated signups: Bots may create many accounts. CAPTCHA, rate limiting, and signup monitoring can help reduce this risk.



3\. Part C – Security findings



Finding 1: File ownership validation

\-Problem: A logged-in user could try to access another user's file by changing the file ID in the API request.

\- Misuse: An attacker could read another user's file information.

\- Severity: High.

\- Fix: Check file ownership before returning file details.



Finding 2: Webhook validation

\- Problem: Webhook processing needed stronger validation of payment status and related data.

\- Misuse: Invalid or unexpected webhook data could affect payment processing.

\- Severity: High.

\- Fix: Validate the webhook status, user, pack, and payment ID. Keep duplicate webhook protection.



4\. What I did not finish



\- I completed the listed implementation and written assessment tasks.

\- I would still perform a full end-to-end review with real payment provider sandbox events and production-like testing before a live release.



5\. What I would do next



\- Add stronger signup abuse protection.

\- Add more security tests for file access and payment webhooks.

\- Test the full application flow from signup to document processing.

\- Add monitoring and alerts for payment and API failures.

\- Review deployment and environment configuration before production.

