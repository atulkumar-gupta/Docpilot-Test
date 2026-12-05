\# Part D – Code Review Answers



\## 1. RideRules.kt – What does this code do?



The code checks whether a ride offer should be accepted or rejected.



It checks three conditions:



\- Fare must be at least ₹60.

\- Pickup distance must not be more than 2 km.

\- Fare per drop kilometer must be at least ₹10.



The offer is accepted only when all conditions pass.



\## 2. Current output vs expected output



| Case | Current behavior | Expected behavior | Reason |

|---|---|---|---|

| a. ₹1,250, 1.2 km, 40 km | Rejected | Accepted | Fare is incorrectly parsed as 1 instead of 1250. |

| b. ₹90, 850 m, 6 km | Rejected | Accepted | 850 meters is incorrectly converted to 8.5 km instead of 0.85 km. |

| c. ₹70, 1 km, 0 km | Accepted | Rejected | Division by zero produces Infinity, so the rate check passes. |

| d. ₹80, 1.5 kms, 5 km | Parsing error | Accepted | The parser does not correctly handle the "kms" suffix. |



\## 3. Bugs and risks in RideRules.kt and AcceptService



\### RideRules.kt



1\. Amount parsing stops at the comma, so ₹1,250 becomes 1.

2\. Decimal amounts are not handled correctly.

3\. Meters are divided by 100 instead of 1000.

4\. The "kms" suffix is not handled correctly.

5\. Invalid input can become 0, which may give incorrect results.

6\. A zero drop distance can cause division by zero.

7\. Negative or invalid distances are not properly checked.



\### AcceptService



1\. `rootInActiveWindow` can be null, which may cause a crash.

2\. The service does not check which app generated the accessibility event.

3\. It can process the same offer multiple times.

4\. It clicks the first node containing "Accept" without confirming that it belongs to the correct offer.

5\. It does not check whether the click was successful.

6\. Hardcoded view IDs may stop working after an app update.

7\. Missing offer details are treated as empty strings instead of being validated.

8\. `onInterrupt()` does not handle interruption.

9\. Rules are hardcoded, making them difficult to update.



\## 4. Fixed parseAmount and parseKm



```kotlin

fun parseAmount(text: String): Double? {

&#x20;   val cleaned = text

&#x20;       .replace("₹", "")

&#x20;       .replace(",", "")

&#x20;       .trim()



&#x20;   val amount = cleaned.toDoubleOrNull()



&#x20;   return amount?.takeIf {

&#x20;       it.isFinite() \&\& it >= 0

&#x20;   }

}



fun parseKm(text: String): Double? {

&#x20;   val cleaned = text

&#x20;       .trim()

&#x20;       .lowercase()



&#x20;   val isMeters = cleaned.endsWith("meters") ||

&#x20;       cleaned.endsWith("meter") ||

&#x20;       cleaned.endsWith("m")



&#x20;   val numberText = when {

&#x20;       cleaned.endsWith("kms") -> cleaned.removeSuffix("kms").trim()

&#x20;       cleaned.endsWith("km") -> cleaned.removeSuffix("km").trim()

&#x20;       cleaned.endsWith("meters") -> cleaned.removeSuffix("meters").trim()

&#x20;       cleaned.endsWith("meter") -> cleaned.removeSuffix("meter").trim()

&#x20;       cleaned.endsWith("m") -> cleaned.removeSuffix("m").trim()

&#x20;       else -> cleaned

&#x20;   }



&#x20;   val distance = numberText.toDoubleOrNull()

&#x20;       ?: return null



&#x20;   if (!distance.isFinite() || distance < 0) {

&#x20;       return null

&#x20;   }



&#x20;   return if (isMeters) distance / 1000.0 else distance

}

```



The ride acceptance logic should also validate parsed values and reject zero drop distance:



```kotlin

fun shouldAccept(

&#x20;   fareText: String,

&#x20;   pickupText: String,

&#x20;   dropText: String

): Boolean {

&#x20;   val fare = parseAmount(fareText) ?: return false

&#x20;   val pickup = parseKm(pickupText) ?: return false

&#x20;   val drop = parseKm(dropText) ?: return false



&#x20;   if (drop <= 0) return false



&#x20;   val ratePerKm = fare / drop



&#x20;   return fare >= minFare \&\&

&#x20;       pickup <= maxPickupKm \&\&

&#x20;       ratePerKm >= minRatePerKm

}

```



\## 5. Listing screen – Why can the list be empty?



The Firestore query uses:



```dart

.where('status', isEqualTo: 'Active')

```



But the database stores lowercase values such as `active`, `paused`, and `deleted`.



Firestore string matching is case-sensitive. Therefore, the query does not match documents with status `active`.



The query should use:



```dart

.where('status', isEqualTo: 'active')

```



\## 6. Why can the app crash after fixing issue #5?



Older Firestore documents may not contain the `rating` field because rating was added only six months ago.



The existing code directly accesses:



```dart

rating: m\['rating']

```



If the field is missing or null, directly casting it to `double` can cause a runtime error.



The `rent` field can also cause a type error because some admin entries store values like `4500.0`, while the app expects an integer.



\## 7. Other problems in the listing code



1\. Old documents may not contain the rating field.

2\. Rent values may be stored as integers or doubles.

3\. Direct type casting can cause runtime crashes.

4\. Missing title or status fields can cause errors.

5\. The app should handle deleted and paused listings correctly.

6\. Old app versions are still using the same Firestore collection, so changing the schema directly can break them.



\## 8. Fixed Listing.fromDoc



```dart

factory Listing.fromDoc(

&#x20; DocumentSnapshot<Map<String, dynamic>> doc,

) {

&#x20; final data = doc.data() ?? {};



&#x20; final rentValue = data\['rent'];



&#x20; return Listing(

&#x20;   id: doc.id,

&#x20;   title: data\['title']?.toString() ?? '',

&#x20;   rent: rentValue is num ? rentValue.toInt() : 0,

&#x20;   status: data\['status']?.toString().toLowerCase() ?? 'active',

&#x20;   rating: data\['rating'] is num

&#x20;       ? (data\['rating'] as num).toDouble()

&#x20;       : 0.0,

&#x20; );

}

```



This handles missing fields and supports both integer and decimal rent values.



\## 9. Migration plan: rent to monthlyRent



I would use a gradual migration because old app versions are still active.



1\. First, add the new `monthlyRent` field without removing the old `rent` field.

2\. Update the new app version to read `monthlyRent` first and use `rent` as a fallback.

3\. During the transition, write both `rent` and `monthlyRent` fields.

4\. Run a migration script to copy existing `rent` values into `monthlyRent`.

5\. Test the changes with old and new app versions.

6\. Monitor Firestore errors and missing values after deployment.

7\. Once old app versions are no longer supported, stop writing the old `rent` field.

8\. Remove the old field only after confirming that no supported app version depends on it.



This approach keeps the application working during the migration.

