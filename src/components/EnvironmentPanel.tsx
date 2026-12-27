"use client";

import { ENDPOINTS } from "@/lib/constants";

import AiAgentCard from "./AiAgentCard";
import ConnectionCard from "./ConnectionCard";
import { AllJobsProvider } from "@/lib/allJobs";
import AllJobsSwitchCard from "./AllJobsSwitchCard";
import DatabaseCopyJobSettingsCard from "./DatabaseCopyJobSettingsCard";
import DiscoveryJobSettingsCard from "./DiscoveryJobSettingsCard";
import Discover2SettingsCard from "./Discover2SettingsCard";
import StandbyDatabaseCard from "./StandbyDatabaseCard";
import SecondRedisCard from "./SecondRedisCard";
import styles from "./EnvironmentPanel.module.css";
import EvidenceJobSettingsCard from "./EvidenceJobSettingsCard";
import InterestJobSettingsCard from "./InterestJobSettingsCard";
import ResearchJobSettingsCard from "./ResearchJobSettingsCard";
import GmailJobSettingsCard from "./GmailJobSettingsCard";
import JobSettingsCard from "./JobSettingsCard";
import { CacheGroupCard, DatabaseGroupCard, StreamGroupCard } from "./ConnectionGroupCard";
import Panel from "./Panel";
import SignupCodeCard from "./SignupCodeCard";

// Environment config: where each part of the app finds the next one. Every setting is one row; open it to change it.
// A change is saved only when the new one answers, is used at once, and returns to the deployed setting when that service restarts.
// Passwords and other secrets stay in the server environment and are never shown here.
export default function EnvironmentPanel() {
  return (
    <Panel page title="Environment config" hint="Open a setting to change it. A change is used at once and goes back to the deployed setting when that service restarts.">
      <h3 className={styles.group}>Service addresses</h3>
      <div className={styles.list}>
        <ConnectionCard
          title="UI to BFF"
          hint="Where this website calls"
          mode="urlparts"
          example="172.27.99.226"
          endpoints={ENDPOINTS.connections.bff}
        />
        <ConnectionCard
          title="BFF to BSS"
          hint="Where the BFF calls"
          mode="urlparts"
          example="172.27.99.226"
          endpoints={ENDPOINTS.connections.bss}
        />
        <AiAgentCard>
          <DiscoveryJobSettingsCard />
          <Discover2SettingsCard />
        </AiAgentCard>
      </div>

      <h3 className={styles.group}>Data services</h3>
      <div className={styles.list}>
        <DatabaseGroupCard>
        <ConnectionCard
          title="BFF server DB"
          hint="The live database"
          mode="hostport"
          credentials
          paste="postgres"
          example="db.example.com"
          endpoints={ENDPOINTS.environment.postgres}
          offNote="Inactive: the main database is not used. The BSS serves from the standby, read only, so nothing can be saved until it is switched on again."
        />
        <StandbyDatabaseCard />
        </DatabaseGroupCard>
        <CacheGroupCard>
        <ConnectionCard
          title="Redis"
          hint="Cache and limits"
          mode="hostport"
          credentials
          paste="redis"
          example="redis.example.com"
          endpoints={ENDPOINTS.environment.redis}
          offNote="Inactive: Redis is not used. The BSS uses its own internal cache, login attempt counters and lock instead, for this server only, until Redis is switched on again."
        />
        <SecondRedisCard />
        </CacheGroupCard>
        <StreamGroupCard />
      </div>
      <h3 className={styles.group}>Jobs</h3>
      <AllJobsProvider>
      <div className={styles.list}>
        <AllJobsSwitchCard />
        <JobSettingsCard />
        <GmailJobSettingsCard />
        <EvidenceJobSettingsCard />
        <InterestJobSettingsCard />
        <ResearchJobSettingsCard />
        <DatabaseCopyJobSettingsCard />
      </div>
      </AllJobsProvider>
      <h3 className={styles.group}>Sign-up</h3>
      <div className={styles.list}>
        <SignupCodeCard />
      </div>
      <p className={styles.note}>For the data services you can change the host, port, username and password. The database name and other options stay as deployed.</p>
    </Panel>
  );
}
