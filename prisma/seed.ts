import { config as loadEnv } from "dotenv";
import { PrismaClient } from "@prisma/client";

loadEnv({ path: ".env.local" });
loadEnv();

const prisma = new PrismaClient();

const hotelsSeed = [
  {
    slug: "elia-boutique-hotel",
    data: {
      name: "Elia Boutique Hotel",
      description:
        "Μπουτίκ παραθαλάσσιο ξενοδοχείο 20 δωματίων με ανεμπόδιστη θέα στη θάλασσα. Δεν διαθέτει 24ωρη ρεσεψιόν — η άφιξη γίνεται εύκολα με self check-in μέσω κωδικού πρόσβασης.",
      address: "Παραλιακή Οδός 18, Νάξος 84300, Ελλάδα",
      phone: "+30 22850 00101",
      email: "info@eliaboutiquehotel.example",
      checkinTime: "15:00",
      checkoutTime: "11:00",
      amenities: [
        "Self check-in (χωρίς 24ωρη ρεσεψιόν)",
        "Δωρεάν Wi-Fi",
        "Θέα στη θάλασσα",
        "Κλιματισμός",
        "Πρωινό",
        "Μπαλκόνι / Βεράντα",
        "Καθημερινή καθαριότητα",
      ],
      cancellationPolicy:
        "Δωρεάν ακύρωση έως 7 ημέρες πριν την άφιξη. Σε περίπτωση ακύρωσης εντός 7 ημερών ή μη εμφάνισης χρεώνεται η πρώτη διανυκτέρευση.",
      bookingUrl: "https://eliaboutiquehotel.example/book",
      isActive: true,
    },
    roomTypes: [
      {
        name: "Double Sea View",
        description:
          "Φωτεινό δίκλινο δωμάτιο με ιδιωτικό μπαλκόνι και πανοραμική θέα στο Αιγαίο.",
        maxGuests: 2,
        totalRooms: 12,
        basePricePerNight: "130.00",
        currency: "EUR",
      },
      {
        name: "Junior Suites",
        description:
          "Ευρύχωρη σουίτα με καθιστικό, queen-size κρεβάτι και προσεγμένο κυκλαδίτικο design.",
        maxGuests: 3,
        totalRooms: 8,
        basePricePerNight: "190.00",
        currency: "EUR",
      },
    ],
  },
  {
    slug: "aegaeon-palace-resort",
    data: {
      name: "Aegaeon Palace Resort",
      description:
        "Πλήρως εξοπλισμένο resort 40 δωματίων ιδανικό για οικογένειες και ζευγάρια. Διαθέτει 24ωρη ρεσεψιόν, εστιατόριο και υπηρεσία μεταφοράς από/προς το αεροδρόμιο (airport transfer).",
      address: "Λεωφόρος Αιγαίου 42, Χανιά 73100, Ελλάδα",
      phone: "+30 28210 00202",
      email: "reservations@aegaeonpalace.example",
      checkinTime: "15:00",
      checkoutTime: "11:00",
      amenities: [
        "24ωρη ρεσεψιόν",
        "Εστιατόριο",
        "Airport transfer",
        "Πισίνα",
        "Δωρεάν Wi-Fi",
        "Δωρεάν χώρος στάθμευσης",
        "Κλιματισμός",
        "Room service",
      ],
      cancellationPolicy:
        "Δωρεάν ακύρωση έως 14 ημέρες πριν την άφιξη. Για ακυρώσεις εντός 14 ημερών χρεώνεται το 50% του συνολικού ποσού της διαμονής.",
      bookingUrl: "https://aegaeonpalace.example/book",
      isActive: true,
    },
    roomTypes: [
      {
        name: "Standard Rooms",
        description:
          "Άνετο κλασικό δωμάτιο με όλες τις σύγχρονες παροχές και θέα στον κήπο.",
        maxGuests: 2,
        totalRooms: 25,
        basePricePerNight: "110.00",
        currency: "EUR",
      },
      {
        name: "Family Rooms",
        description:
          "Ευρύχωρο οικογενειακό δωμάτιο κατάλληλο για έως 4 άτομα με ξεχωριστό χώρο ύπνου.",
        maxGuests: 4,
        totalRooms: 10,
        basePricePerNight: "165.00",
        currency: "EUR",
      },
      {
        name: "Executive Suites",
        description:
          "Πολυτελής σουίτα με ευρύχωρο σαλόνι, ιδιωτική βεράντα και premium ανέσεις.",
        maxGuests: 4,
        totalRooms: 5,
        basePricePerNight: "240.00",
        currency: "EUR",
      },
    ],
  },
];

async function main() {
  for (const entry of hotelsSeed) {
    const hotel = await prisma.hotel.upsert({
      where: { slug: entry.slug },
      update: entry.data,
      create: {
        slug: entry.slug,
        ...entry.data,
      },
    });

    for (const roomType of entry.roomTypes) {
      await prisma.roomType.upsert({
        where: {
          hotelId_name: {
            hotelId: hotel.id,
            name: roomType.name,
          },
        },
        update: roomType,
        create: {
          hotelId: hotel.id,
          ...roomType,
        },
      });
    }
  }

  const hotels = await prisma.hotel.findMany({
    include: { roomTypes: { orderBy: { basePricePerNight: "asc" } } },
    orderBy: { name: "asc" },
  });

  console.log("Seed completed successfully:");
  for (const hotel of hotels) {
    const totalRooms = hotel.roomTypes.reduce(
      (sum, rt) => sum + rt.totalRooms,
      0
    );
    console.log(`- ${hotel.name} (${totalRooms} δωμάτια συνολικά)`);
    for (const rt of hotel.roomTypes) {
      console.log(
        `  • ${rt.totalRooms}x ${rt.name} @ ${rt.basePricePerNight} ${rt.currency}/βράδυ`
      );
    }
  }
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
