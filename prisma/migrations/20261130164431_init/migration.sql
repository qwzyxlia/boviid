-- CreateTable
CREATE TABLE "Animal" (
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Animal_breedId_fkey" FOREIGN KEY ("breedId") REFERENCES "Breed" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Animal_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "HerdGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Animal_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Animal_fatherBullId_fkey" FOREIGN KEY ("fatherBullId") REFERENCES "Bull" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Breed" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "HerdGroup" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "sortOrder" INTEGER NOT NULL DEFAULT 100
);

-- CreateTable
CREATE TABLE "Bull" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "name" TEXT,
    "breed" TEXT,
    "supplier" TEXT,
    "country" TEXT
);

-- CreateTable
CREATE TABLE "Insemination" (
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Insemination_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Insemination_bullId_fkey" FOREIGN KEY ("bullId") REFERENCES "Bull" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Calving" (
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
    CONSTRAINT "Calving_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Calving_calfAnimalId_fkey" FOREIGN KEY ("calfAnimalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MilkTest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "milkKg" REAL,
    "fatPct" REAL,
    "proteinPct" REAL,
    "scc" INTEGER,
    "dim" INTEGER,
    CONSTRAINT "MilkTest_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Diagnosis" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER'
);

-- CreateTable
CREATE TABLE "MedicalRecord" (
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
    CONSTRAINT "MedicalRecord_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MedicalRecord_diagnosisId_fkey" FOREIGN KEY ("diagnosisId") REFERENCES "Diagnosis" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VetEvent" (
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
    CONSTRAINT "VetEvent_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Movement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "animalId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "fromGroupId" INTEGER,
    "toGroupId" INTEGER,
    "fromRaw" TEXT,
    "toRaw" TEXT,
    "reason" TEXT,
    CONSTRAINT "Movement_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Movement_fromGroupId_fkey" FOREIGN KEY ("fromGroupId") REFERENCES "HerdGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Movement_toGroupId_fkey" FOREIGN KEY ("toGroupId") REFERENCES "HerdGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Disposal" (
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
    CONSTRAINT "Disposal_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DataQualityIssue" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "severity" TEXT NOT NULL DEFAULT 'WARNING',
    "category" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "recordRef" TEXT,
    "message" TEXT NOT NULL,
    "animalId" INTEGER,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DataQualityIssue_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImportRun" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sourceFile" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "rowsRead" INTEGER NOT NULL DEFAULT 0,
    "animals" INTEGER NOT NULL DEFAULT 0,
    "events" INTEGER NOT NULL DEFAULT 0,
    "issues" INTEGER NOT NULL DEFAULT 0,
    "statsJson" TEXT
);

-- CreateIndex
CREATE INDEX "Animal_inventoryNo_idx" ON "Animal"("inventoryNo");

-- CreateIndex
CREATE INDEX "Animal_inzh_idx" ON "Animal"("inzh");

-- CreateIndex
CREATE INDEX "Animal_inzhDigits_idx" ON "Animal"("inzhDigits");

-- CreateIndex
CREATE INDEX "Animal_status_idx" ON "Animal"("status");

-- CreateIndex
CREATE INDEX "Animal_groupId_idx" ON "Animal"("groupId");

-- CreateIndex
CREATE INDEX "Animal_searchKey_idx" ON "Animal"("searchKey");

-- CreateIndex
CREATE INDEX "Animal_inventoryNo_birthDate_idx" ON "Animal"("inventoryNo", "birthDate");

-- CreateIndex
CREATE UNIQUE INDEX "Breed_name_key" ON "Breed"("name");

-- CreateIndex
CREATE UNIQUE INDEX "HerdGroup_name_key" ON "HerdGroup"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Bull_code_key" ON "Bull"("code");

-- CreateIndex
CREATE INDEX "Insemination_animalId_date_idx" ON "Insemination"("animalId", "date");

-- CreateIndex
CREATE INDEX "Insemination_date_idx" ON "Insemination"("date");

-- CreateIndex
CREATE INDEX "Calving_motherId_date_idx" ON "Calving"("motherId", "date");

-- CreateIndex
CREATE INDEX "Calving_calfAnimalId_idx" ON "Calving"("calfAnimalId");

-- CreateIndex
CREATE INDEX "Calving_date_idx" ON "Calving"("date");

-- CreateIndex
CREATE INDEX "MilkTest_date_idx" ON "MilkTest"("date");

-- CreateIndex
CREATE UNIQUE INDEX "MilkTest_animalId_date_key" ON "MilkTest"("animalId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Diagnosis_code_key" ON "Diagnosis"("code");

-- CreateIndex
CREATE INDEX "MedicalRecord_animalId_date_idx" ON "MedicalRecord"("animalId", "date");

-- CreateIndex
CREATE INDEX "MedicalRecord_date_idx" ON "MedicalRecord"("date");

-- CreateIndex
CREATE INDEX "MedicalRecord_linkStatus_idx" ON "MedicalRecord"("linkStatus");

-- CreateIndex
CREATE INDEX "VetEvent_animalId_date_idx" ON "VetEvent"("animalId", "date");

-- CreateIndex
CREATE INDEX "VetEvent_type_date_idx" ON "VetEvent"("type", "date");

-- CreateIndex
CREATE INDEX "Movement_animalId_date_idx" ON "Movement"("animalId", "date");

-- CreateIndex
CREATE INDEX "Movement_date_idx" ON "Movement"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Disposal_animalId_key" ON "Disposal"("animalId");

-- CreateIndex
CREATE INDEX "Disposal_date_idx" ON "Disposal"("date");

-- CreateIndex
CREATE INDEX "DataQualityIssue_category_idx" ON "DataQualityIssue"("category");

-- CreateIndex
CREATE INDEX "DataQualityIssue_severity_idx" ON "DataQualityIssue"("severity");
