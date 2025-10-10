-- CreateTable
CREATE TABLE "jules_sessions" (
    "sessionId" TEXT NOT NULL,
    "discordUserId" TEXT NOT NULL,
    "discordChannelId" TEXT NOT NULL,
    "discordMessageId" TEXT,
    "prompt" TEXT NOT NULL,
    "sourceRepo" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "guildName" TEXT,
    "channelName" TEXT,
    "channelDescription" TEXT,
    "contextMessages" JSONB,
    "suggestedAlternatives" JSONB,

    CONSTRAINT "jules_sessions_pkey" PRIMARY KEY ("sessionId")
);

-- CreateTable
CREATE TABLE "session_activities" (
    "activityId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_activities_pkey" PRIMARY KEY ("activityId")
);

-- AddForeignKey
ALTER TABLE "session_activities" ADD CONSTRAINT "session_activities_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "jules_sessions"("sessionId") ON DELETE CASCADE ON UPDATE CASCADE;
