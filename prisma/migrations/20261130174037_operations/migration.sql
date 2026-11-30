-- CreateTable
CREATE TABLE "User" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "assignedGroupId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_assignedGroupId_fkey" FOREIGN KEY ("assignedGroupId") REFERENCES "HerdGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "actorId" INTEGER,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" INTEGER,
    "animalId" INTEGER,
    "summary" TEXT NOT NULL,
    "beforeJson" TEXT,
    "afterJson" TEXT,
    "revertedAt" DATETIME,
    "revertedById" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditLog_revertedById_fkey" FOREIGN KEY ("revertedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditLog_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Animal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "inventoryNo" INTEGER NOT NULL,
    "inzh" TEXT,
    "inzhDigits" TEXT,
    "name" TEXT,
    "nameLower" TEXT,
    "sex" TEXT,
    "breedId" INTEGER,
    "breedRaw" TEXT,
    "groupId" INTEGER,
    "groupRaw" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "birthDate" DATETIME,
    "arrivalDate" DATETIME,
    "origin" TEXT,
    "originCountryNo" TEXT,
    "motherId" INTEGER,
    "fatherBullId" INTEGER,
    "inRegistry" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "searchKey" TEXT,
    "healthStatus" TEXT NOT NULL DEFAULT 'HEALTHY',
    "milkWithdrawalDays" INTEGER,
    "milkWithdrawalUntil" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Animal_breedId_fkey" FOREIGN KEY ("breedId") REFERENCES "Breed" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Animal_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "HerdGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Animal_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Animal_fatherBullId_fkey" FOREIGN KEY ("fatherBullId") REFERENCES "Bull" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Animal" ("arrivalDate", "birthDate", "breedId", "breedRaw", "createdAt", "fatherBullId", "groupId", "groupRaw", "id", "inRegistry", "inventoryNo", "inzh", "inzhDigits", "motherId", "name", "nameLower", "notes", "origin", "originCountryNo", "searchKey", "sex", "status", "updatedAt") SELECT "arrivalDate", "birthDate", "breedId", "breedRaw", "createdAt", "fatherBullId", "groupId", "groupRaw", "id", "inRegistry", "inventoryNo", "inzh", "inzhDigits", "motherId", "name", "nameLower", "notes", "origin", "originCountryNo", "searchKey", "sex", "status", "updatedAt" FROM "Animal";
DROP TABLE "Animal";
ALTER TABLE "new_Animal" RENAME TO "Animal";
CREATE INDEX "Animal_inventoryNo_idx" ON "Animal"("inventoryNo");
CREATE INDEX "Animal_inzh_idx" ON "Animal"("inzh");
CREATE INDEX "Animal_inzhDigits_idx" ON "Animal"("inzhDigits");
CREATE INDEX "Animal_status_idx" ON "Animal"("status");
CREATE INDEX "Animal_groupId_idx" ON "Animal"("groupId");
CREATE INDEX "Animal_searchKey_idx" ON "Animal"("searchKey");
CREATE INDEX "Animal_inventoryNo_birthDate_idx" ON "Animal"("inventoryNo", "birthDate");
CREATE TABLE "new_Calving" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "motherId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "lactationNo" INTEGER,
    "course" TEXT,
    "calfSex" TEXT,
    "calfWeightKg" REAL,
    "calfInventoryNo" INTEGER,
    "calfAnimalId" INTEGER,
    "notes" TEXT,
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Calving_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Calving_calfAnimalId_fkey" FOREIGN KEY ("calfAnimalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Calving" ("calfAnimalId", "calfInventoryNo", "calfSex", "calfWeightKg", "course", "date", "id", "lactationNo", "motherId", "notes") SELECT "calfAnimalId", "calfInventoryNo", "calfSex", "calfWeightKg", "course", "date", "id", "lactationNo", "motherId", "notes" FROM "Calving";
DROP TABLE "Calving";
ALTER TABLE "new_Calving" RENAME TO "Calving";
CREATE INDEX "Calving_motherId_date_idx" ON "Calving"("motherId", "date");
CREATE INDEX "Calving_calfAnimalId_idx" ON "Calving"("calfAnimalId");
CREATE INDEX "Calving_date_idx" ON "Calving"("date");
CREATE TABLE "new_Disposal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "inzh" TEXT,
    "inventoryNo" INTEGER,
    "kind" TEXT,
    "kindRaw" TEXT,
    "reason" TEXT,
    "liveWeightKg" REAL,
    "actNo" TEXT,
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Disposal_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Disposal" ("actNo", "animalId", "date", "id", "inventoryNo", "inzh", "kind", "kindRaw", "liveWeightKg", "reason") SELECT "actNo", "animalId", "date", "id", "inventoryNo", "inzh", "kind", "kindRaw", "liveWeightKg", "reason" FROM "Disposal";
DROP TABLE "Disposal";
ALTER TABLE "new_Disposal" RENAME TO "Disposal";
CREATE UNIQUE INDEX "Disposal_animalId_key" ON "Disposal"("animalId");
CREATE INDEX "Disposal_date_idx" ON "Disposal"("date");
CREATE TABLE "new_Insemination" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "bullId" INTEGER,
    "bullRaw" TEXT,
    "sexedSemen" BOOLEAN,
    "technician" TEXT,
    "heatDetection" TEXT,
    "ultrasoundDate" DATETIME,
    "result" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Insemination_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Insemination_bullId_fkey" FOREIGN KEY ("bullId") REFERENCES "Bull" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Insemination" ("animalId", "bullId", "bullRaw", "createdAt", "date", "heatDetection", "id", "result", "sexedSemen", "technician", "ultrasoundDate") SELECT "animalId", "bullId", "bullRaw", "createdAt", "date", "heatDetection", "id", "result", "sexedSemen", "technician", "ultrasoundDate" FROM "Insemination";
DROP TABLE "Insemination";
ALTER TABLE "new_Insemination" RENAME TO "Insemination";
CREATE INDEX "Insemination_animalId_date_idx" ON "Insemination"("animalId", "date");
CREATE INDEX "Insemination_date_idx" ON "Insemination"("date");
CREATE TABLE "new_MedicalRecord" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER,
    "animalRaw" TEXT,
    "date" DATETIME NOT NULL,
    "diagnosisId" INTEGER,
    "diagnosisRaw" TEXT,
    "drug" TEXT,
    "dose" TEXT,
    "route" TEXT,
    "courseDays" INTEGER,
    "milkWithdrawalDays" INTEGER,
    "vetName" TEXT,
    "linkStatus" TEXT NOT NULL DEFAULT 'LINKED',
    "note" TEXT,
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MedicalRecord_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MedicalRecord_diagnosisId_fkey" FOREIGN KEY ("diagnosisId") REFERENCES "Diagnosis" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_MedicalRecord" ("animalId", "animalRaw", "courseDays", "date", "diagnosisId", "diagnosisRaw", "dose", "drug", "id", "linkStatus", "milkWithdrawalDays", "note", "route", "vetName") SELECT "animalId", "animalRaw", "courseDays", "date", "diagnosisId", "diagnosisRaw", "dose", "drug", "id", "linkStatus", "milkWithdrawalDays", "note", "route", "vetName" FROM "MedicalRecord";
DROP TABLE "MedicalRecord";
ALTER TABLE "new_MedicalRecord" RENAME TO "MedicalRecord";
CREATE INDEX "MedicalRecord_animalId_date_idx" ON "MedicalRecord"("animalId", "date");
CREATE INDEX "MedicalRecord_date_idx" ON "MedicalRecord"("date");
CREATE INDEX "MedicalRecord_linkStatus_idx" ON "MedicalRecord"("linkStatus");
CREATE TABLE "new_MilkTest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "milkKg" REAL,
    "fatPct" REAL,
    "proteinPct" REAL,
    "scc" INTEGER,
    "dim" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MilkTest_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_MilkTest" ("animalId", "date", "dim", "fatPct", "id", "milkKg", "proteinPct", "scc") SELECT "animalId", "date", "dim", "fatPct", "id", "milkKg", "proteinPct", "scc" FROM "MilkTest";
DROP TABLE "MilkTest";
ALTER TABLE "new_MilkTest" RENAME TO "MilkTest";
CREATE INDEX "MilkTest_date_idx" ON "MilkTest"("date");
CREATE UNIQUE INDEX "MilkTest_animalId_date_key" ON "MilkTest"("animalId", "date");
CREATE TABLE "new_Movement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "fromGroupId" INTEGER,
    "toGroupId" INTEGER,
    "fromRaw" TEXT,
    "toRaw" TEXT,
    "reason" TEXT,
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Movement_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Movement_fromGroupId_fkey" FOREIGN KEY ("fromGroupId") REFERENCES "HerdGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Movement_toGroupId_fkey" FOREIGN KEY ("toGroupId") REFERENCES "HerdGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Movement" ("animalId", "date", "fromGroupId", "fromRaw", "id", "reason", "toGroupId", "toRaw") SELECT "animalId", "date", "fromGroupId", "fromRaw", "id", "reason", "toGroupId", "toRaw" FROM "Movement";
DROP TABLE "Movement";
ALTER TABLE "new_Movement" RENAME TO "Movement";
CREATE INDEX "Movement_animalId_date_idx" ON "Movement"("animalId", "date");
CREATE INDEX "Movement_date_idx" ON "Movement"("date");
CREATE TABLE "new_VetEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER,
    "animalRaw" TEXT,
    "date" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "typeRaw" TEXT,
    "method" TEXT,
    "series" TEXT,
    "result" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "resultRaw" TEXT,
    "linkStatus" TEXT NOT NULL DEFAULT 'LINKED',
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VetEvent_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_VetEvent" ("animalId", "animalRaw", "date", "id", "linkStatus", "method", "result", "resultRaw", "series", "type", "typeRaw") SELECT "animalId", "animalRaw", "date", "id", "linkStatus", "method", "result", "resultRaw", "series", "type", "typeRaw" FROM "VetEvent";
DROP TABLE "VetEvent";
ALTER TABLE "new_VetEvent" RENAME TO "VetEvent";
CREATE INDEX "VetEvent_animalId_date_idx" ON "VetEvent"("animalId", "date");
CREATE INDEX "VetEvent_type_date_idx" ON "VetEvent"("type", "date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_assignedGroupId_idx" ON "User"("assignedGroupId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_animalId_idx" ON "AuditLog"("animalId");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");
