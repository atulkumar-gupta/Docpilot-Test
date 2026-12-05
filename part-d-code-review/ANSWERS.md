# Part D – Code Review Answers

## 1. RideRules.kt – What does this code do?

The code checks whether a ride offer should be accepted or rejected.

It checks three conditions:

- Fare must be at least ₹60.
- Pickup distance must not be more than 2 km.
- Fare per drop kilometer must be at least ₹10.

The offer is accepted only when all conditions pass.

## 2. Current output vs expected output

| Case | Current behavior | Expected behavior | Reason |
|---|---|---|---|
| a. ₹1,250, 1.2 km, 40 km | Rejected | Accepted | Fare is incorrectly parsed as 1 instead of 1250. |
| b. ₹90, 850 m, 6 km | Rejected | Accepted | 850 meters is incorrectly converted to 8.5 km instead of 0.85 km. |
| c. ₹70, 1 km, 0 km | Accepted | Rejected | Division by zero produces Infinity, so the rate check passes. |
| d. ₹80, 1.5 kms, 5 km | Parsing error | Accepted | The parser does not correctly handle the "kms" suffix. |

## 3. Bugs and risks in RideRules.kt and AcceptService

### RideRules.kt

1. Amount parsing stops at the comma, so ₹1,250 becomes 1.
2. Decimal amounts are not handled correctly.
3. Meters are divided by 100 instead of 1000.
4. The "kms" suffix is not handled correctly.
5. Invalid input can become 0, which may give incorrect results.
6. A zero drop distance can cause division by zero.
7. Negative or invalid distances are not properly checked.

### AcceptService

1. `rootInActiveWindow` can be null, which may cause a crash.
2. The service does not check which app generated the accessibility event.
3. It can process the same offer multiple times.
4. It clicks the first node containing "Accept" without confirming that it belongs to the correct offer.
5. It does not check whether the click was successful.
6. Hardcoded view IDs may stop working after an app update.
7. Missing offer details are treated as empty strings instead of being validated.
8. `onInterrupt()` does not handle interruption.
9. Rules are hardcoded, making them difficult to update.

## 4. Fixed parseAmount and parseKm

### parseAmount

```kotlin
fun parseAmount(text: String): Double? {
    val cleaned = text
        .replace("₹", "")
        .replace(",", "")
        .trim()

    val amount = cleaned.toDoubleOrNull()
        ?: return null

    return amount.takeIf {
        it.isFinite() && it >= 0
    }
}
```

### parseKm

```kotlin
fun parseKm(text: String): Double? {
    val cleaned = text.trim().lowercase()

    val (numberText, divisor) = when {
        cleaned.endsWith("kms") ->
            cleaned.removeSuffix("kms").trim() to 1.0

        cleaned.endsWith("km") ->
            cleaned.removeSuffix("km").trim() to 1.0

        cleaned.endsWith("meters") ->
            cleaned.removeSuffix("meters").trim() to 1000.0

        cleaned.endsWith("meter") ->
            cleaned.removeSuffix("meter").trim() to 1000.0

        cleaned.endsWith("m") ->
            cleaned.removeSuffix("m").trim() to 1000.0

        else -> cleaned to 1.0
    }

    val distance = numberText.toDoubleOrNull()
        ?: return null

    if (!distance.isFinite() || distance < 0) {
        return null
    }

    return distance / divisor
}
```

This function supports km, kms, meters, meter, and m. It converts meters into kilometers correctly.

### Updated shouldAccept logic

```kotlin
fun shouldAccept(
    fareText: String,
    pickupText: String,
    dropText: String
): Boolean {
    val fare = parseAmount(fareText) ?: return false
    val pickup = parseKm(pickupText) ?: return false
    val drop = parseKm(dropText) ?: return false

    if (drop <= 0) return false

    val ratePerKm = fare / drop

    return fare >= minFare &&
        pickup <= maxPickupKm &&
        ratePerKm >= minRatePerKm
}
```

This checks invalid values and rejects zero drop distance before calculating the rate.

## 5. Listing screen – Why can the list be empty?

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

## 6. Why can the app crash after fixing issue #5?

Older Firestore documents may not contain the `rating` field because rating was added only six months ago.

The existing code directly accesses:

```dart
rating: m['rating']
```

If the field is missing or null, directly casting it to `double` can cause a runtime error.

The `rent` field can also cause a type error because some admin entries store values like `4500.0`, while the app expects an integer.

## 7. Other problems in the listing code

1. Old documents may not contain the rating field.
2. Rent values may be stored as integers or doubles.
3. Direct type casting can cause runtime crashes.
4. Missing title or status fields can cause errors.
5. The app should handle deleted and paused listings correctly.
6. Old app versions are still using the same Firestore collection, so changing the schema directly can break them.

## 8. Fixed Listing.fromDoc

```dart
factory Listing.fromDoc(
  DocumentSnapshot<Map<String, dynamic>> doc,
) {
  final data = doc.data() ?? {};

  final rentValue = data['rent'];

  return Listing(
    id: doc.id,
    title: data['title']?.toString() ?? '',
    rent: rentValue is num ? rentValue.toInt() : 0,
    status: data['status']?.toString().toLowerCase() ?? 'active',
    rating: data['rating'] is num
        ? (data['rating'] as num).toDouble()
        : 0.0,
  );
}
```

This handles missing fields and supports both integer and decimal rent values.

## 9. Migration plan: rent to monthlyRent

I would use a gradual migration because old app versions are still active.

1. First, add the new `monthlyRent` field without removing the old `rent` field.
2. Update the new app version to read `monthlyRent` first and use `rent` as a fallback.
3. During the transition, write both `rent` and `monthlyRent` fields.
4. Run a migration script to copy existing `rent` values into `monthlyRent`.
5. Test the changes with old and new app versions.
6. Monitor Firestore errors and missing values after deployment.
7. Once old app versions are no longer supported, stop writing the old `rent` field.
8. Remove the old field only after confirming that no supported app version depends on it.

This approach keeps the application working during the migration.