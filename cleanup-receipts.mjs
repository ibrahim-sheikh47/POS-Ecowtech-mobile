import admin from "firebase-admin";

// Load service account key
import serviceAccount from "./serviceAccountKey.json" assert { type: "json" };

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function cleanupReceipts() {
  try {
    const snapshot = await db.collection("POS-receipts").get();
    const seen = new Set();
    let deletedCount = 0;

    for (const doc of snapshot.docs) {
      const data = doc.data();

      // Create a "fingerprint" to detect duplicates
      const fingerprint = `${data.receiptNumber}-${data.date}-${data.total}`;

      if (seen.has(fingerprint)) {
        console.log(`Deleting duplicate: ${doc.id}`);
        await db.collection("POS-receipts").doc(doc.id).delete();
        deletedCount++;
      } else {
        seen.add(fingerprint);
      }
    }

    console.log(`Cleanup complete. Deleted ${deletedCount} duplicates.`);
  } catch (error) {
    console.error("Error cleaning up receipts:", error);
  }
}

cleanupReceipts();
