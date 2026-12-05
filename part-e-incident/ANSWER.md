Part E – Production Incident Response



1\. What caused the incident?



The incident was caused by an incorrect Firestore security rules deployment.



The previous rule allowed authenticated users to read their own bookings:



```javascript

allow read: if request.auth != null \&\&

&#x20; resource.data.userId == request.auth.uid;

```



The new rule allowed reading only for admins:



```javascript

allow read: if isAdmin();

```



Because of this change, normal users could no longer read their own bookings.



This caused the `PERMISSION\_DENIED` errors and the blank bookings page.



The payment issue may also be related to the booking flow failing after payment was completed. I would check the payment and booking logs before confirming the exact reason for that issue.



2\. What would I do in the first 15 minutes?



First 5 minutes



1\. Acknowledge the incident and inform the team.

2\. Confirm that the issue is affecting production users.

3\. Check the Firestore error logs and confirm the `PERMISSION\_DENIED` errors.

4\. Pause any further production deployments.

5\. Review the latest Firestore rules change.



Next 5 minutes



1\. Compare the new rules with the previous working rules.

2\. Confirm that the booking read permission was removed for normal users.

3\. Restore the correct permission using a reviewed rules change.

4\. Deploy the corrected Firestore rules.



Last 5 minutes



1\. Test booking access with a normal authenticated user.

2\. Confirm that users cannot read another user's bookings.

3\. Test admin access.

4\. Check booking and payment logs.

5\. Monitor error logs and ask support to confirm whether new complaints have stopped.



3\. Correct Firestore security rule



The rule should allow authenticated users to read their own bookings and admins to access bookings according to the admin permissions.



```javascript

match /bookings/{bookingId} {

&#x20; allow read: if request.auth != null \&\&

&#x20;   (resource.data.userId == request.auth.uid || isAdmin());



&#x20; allow create: if request.auth != null \&\&

&#x20;   request.resource.data.userId == request.auth.uid;



&#x20; allow update, delete: if request.auth != null \&\&

&#x20;   isAdmin();

}

```



This keeps user booking data private while allowing admins to manage bookings.



4\. How would I confirm the fix?



I would verify the following cases:



1\. A logged-in user can read their own bookings.

2\. A user cannot read another user's bookings.

3\. An admin can read bookings.

4\. An unauthenticated user cannot read bookings.

5\. A user can create a booking with their own user ID.

6\. A user cannot create a booking using another user's ID.

7\. Booking and payment flows work correctly.

8\. Firestore logs no longer show unexpected permission errors.



I would also monitor support complaints and production logs after deployment.



5\. Message to support and customers



Hi Team,



We identified an issue with the Firestore security rules after the latest deployment. It affected users' access to their bookings.



We are correcting the rules and checking the booking and payment flows. Please share any new reports with the development team.



We will confirm once the issue is fully resolved.



Sorry for the inconvenience.



Thanks,  

Development Team



6\. What would I change to prevent this in the future?



1\. Never deploy Firestore security rules directly to production without review.

2\. Use a pull request and require approval before deployment.

3\. Test security rules in the Firebase Emulator Suite.

4\. Add automated tests for normal users, admins, and unauthenticated users.

5\. Use a staging environment before production deployment.

6\. Add CI/CD checks for Firestore rules.

7\. Keep a copy of the last working rules for quick rollback.

8\. Monitor production errors and set alerts for permission failures.

9\. Maintain a clear incident response and rollback process.



Conclusion



The main issue was a security rules change that removed normal users' permission to read their own bookings.



I would restore the correct access, test all user roles, monitor production, and improve the deployment process to prevent the same issue in the future.

