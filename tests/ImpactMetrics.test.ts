import { describe, expect, it, vi, beforeEach } from "vitest";

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface Campaign {
  owner: string;
  createdAt: number;
  active: boolean;
  description: string;
}

interface Metric {
  metricType: string;
  currentValue: number;
  lastUpdated: number;
  verified: boolean;
  verifier?: string;
  description: string;
}

interface MetricHistory {
  value: number;
  timestamp: number;
  verifier: string;
  notes: string;
}

interface ContractState {
  admin: string;
  paused: boolean;
  metricCounter: number;
  campaigns: Map<number, Campaign>;
  metrics: Map<string, Metric>; // Key: `${campaignId}-${metricId}`
  metricHistory: Map<string, MetricHistory>; // Key: `${campaignId}-${metricId}-${updateId}`
  oracles: Map<string, boolean>;
  admins: Map<string, boolean>;
  metricUpdateCounters: Map<string, number>; // Key: `${campaignId}-${metricId}`
}

// Mock contract implementation
class ImpactMetricsMock {
  private state: ContractState = {
    admin: "deployer",
    paused: false,
    metricCounter: 0,
    campaigns: new Map(),
    metrics: new Map(),
    metricHistory: new Map(),
    oracles: new Map(),
    admins: new Map([["deployer", true]]),
    metricUpdateCounters: new Map(),
  };

  private blockHeight = 100; // Simulated block height

  private ERR_UNAUTHORIZED = 100;
  private ERR_PAUSED = 101;
  private ERR_INVALID_CAMPAIGN = 102;
  private ERR_INVALID_METRIC = 103;
  private ERR_INVALID_VALUE = 104;
  private ERR_ALREADY_VERIFIED = 105;
  private ERR_NOT_ORACLE = 106;
  private ERR_METRIC_EXISTS = 107;
  private ERR_INVALID_DESCRIPTION = 108;
  private ERR_HISTORY_LIMIT = 109;
  private ERR_INVALID_OWNER = 110;

  private MAX_DESCRIPTION_LEN = 500;
  private MAX_HISTORY_ENTRIES = 50;

  // Simulate block height increase
  private incrementBlockHeight() {
    this.blockHeight += 1;
  }

  setAdmin(caller: string, newAdmin: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  addAdmin(caller: string, newAdmin: string): ClarityResponse<boolean> {
    if (!this.isAdmin(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (this.state.admins.get(newAdmin)) {
      return { ok: false, value: this.ERR_ALREADY_VERIFIED };
    }
    this.state.admins.set(newAdmin, true);
    return { ok: true, value: true };
  }

  removeAdmin(caller: string, admin: string): ClarityResponse<boolean> {
    if (!this.isAdmin(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (admin === this.state.admin) {
      return { ok: false, value: this.ERR_INVALID_OWNER };
    }
    this.state.admins.delete(admin);
    return { ok: true, value: true };
  }

  pauseContract(caller: string): ClarityResponse<boolean> {
    if (!this.isAdmin(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = true;
    return { ok: true, value: true };
  }

  unpauseContract(caller: string): ClarityResponse<boolean> {
    if (!this.isAdmin(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = false;
    return { ok: true, value: true };
  }

  addOracle(caller: string, oracle: string): ClarityResponse<boolean> {
    if (!this.isAdmin(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (this.state.oracles.get(oracle)) {
      return { ok: false, value: this.ERR_ALREADY_VERIFIED };
    }
    this.state.oracles.set(oracle, true);
    return { ok: true, value: true };
  }

  removeOracle(caller: string, oracle: string): ClarityResponse<boolean> {
    if (!this.isAdmin(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    this.state.oracles.delete(oracle);
    return { ok: true, value: true };
  }

  createCampaign(caller: string, description: string): ClarityResponse<number> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    this.incrementBlockHeight();
    const campaignId = this.state.metricCounter + 1;
    this.state.metricCounter = campaignId;
    this.state.campaigns.set(campaignId, {
      owner: caller,
      createdAt: this.blockHeight,
      active: true,
      description,
    });
    // Simulate per-campaign metric counter
    this.state.metricUpdateCounters.set(`${campaignId}-0`, 0);
    return { ok: true, value: campaignId };
  }

  deactivateCampaign(caller: string, campaignId: number): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const campaign = this.state.campaigns.get(campaignId);
    if (!campaign || campaign.owner !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    campaign.active = false;
    this.state.campaigns.set(campaignId, campaign);
    return { ok: true, value: true };
  }

  addMetric(
    caller: string,
    campaignId: number,
    metricType: string,
    initialValue: number,
    description: string
  ): ClarityResponse<number> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const campaign = this.state.campaigns.get(campaignId);
    if (!campaign || campaign.owner !== caller || !campaign.active) {
      return { ok: false, value: this.ERR_INVALID_CAMPAIGN };
    }
    if (description.length === 0) {
      return { ok: false, value: this.ERR_INVALID_DESCRIPTION };
    }
    this.incrementBlockHeight();
    let metricCounter = (this.state.metricUpdateCounters.get(`${campaignId}-0`) ?? 0) + 1;
    this.state.metricUpdateCounters.set(`${campaignId}-0`, metricCounter);
    const metricId = metricCounter;
    const metricKey = `${campaignId}-${metricId}`;
    if (this.state.metrics.has(metricKey)) {
      return { ok: false, value: this.ERR_METRIC_EXISTS };
    }
    this.state.metrics.set(metricKey, {
      metricType,
      currentValue: initialValue,
      lastUpdated: this.blockHeight,
      verified: false,
      description,
    });
    const historyKey = `${campaignId}-${metricId}-1`;
    this.state.metricHistory.set(historyKey, {
      value: initialValue,
      timestamp: this.blockHeight,
      verifier: caller,
      notes: "Initial metric creation",
    });
    this.state.metricUpdateCounters.set(`${campaignId}-${metricId}`, 1);
    return { ok: true, value: metricId };
  }

  updateMetric(
    caller: string,
    campaignId: number,
    metricId: number,
    newValue: number,
    notes: string
  ): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (!this.state.oracles.get(caller)) {
      return { ok: false, value: this.ERR_NOT_ORACLE };
    }
    if (newValue <= 0) {
      return { ok: false, value: this.ERR_INVALID_VALUE };
    }
    const metricKey = `${campaignId}-${metricId}`;
    const metric = this.state.metrics.get(metricKey);
    if (!metric) {
      return { ok: false, value: this.ERR_INVALID_METRIC };
    }
    if (metric.verified) {
      return { ok: false, value: this.ERR_ALREADY_VERIFIED };
    }
    this.incrementBlockHeight();
    let updateCounter = (this.state.metricUpdateCounters.get(`${campaignId}-${metricId}`) ?? 0) + 1;
    if (updateCounter > this.MAX_HISTORY_ENTRIES) {
      return { ok: false, value: this.ERR_HISTORY_LIMIT };
    }
    this.state.metricUpdateCounters.set(`${campaignId}-${metricId}`, updateCounter);
    const historyKey = `${campaignId}-${metricId}-${updateCounter}`;
    this.state.metricHistory.set(historyKey, {
      value: newValue,
      timestamp: this.blockHeight,
      verifier: caller,
      notes,
    });
    metric.currentValue = newValue;
    metric.lastUpdated = this.blockHeight;
    metric.verified = true;
    metric.verifier = caller;
    this.state.metrics.set(metricKey, metric);
    return { ok: true, value: true };
  }

  unverifyMetric(caller: string, campaignId: number, metricId: number): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (!this.isAdmin(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    const metricKey = `${campaignId}-${metricId}`;
    const metric = this.state.metrics.get(metricKey);
    if (!metric) {
      return { ok: false, value: this.ERR_INVALID_METRIC };
    }
    metric.verified = false;
    delete metric.verifier;
    this.state.metrics.set(metricKey, metric);
    return { ok: true, value: true };
  }

  getCampaign(campaignId: number): ClarityResponse<Campaign | null> {
    return { ok: true, value: this.state.campaigns.get(campaignId) ?? null };
  }

  getMetric(campaignId: number, metricId: number): ClarityResponse<Metric | null> {
    const metricKey = `${campaignId}-${metricId}`;
    return { ok: true, value: this.state.metrics.get(metricKey) ?? null };
  }

  getMetricHistory(campaignId: number, metricId: number, updateId: number): ClarityResponse<MetricHistory | null> {
    const historyKey = `${campaignId}-${metricId}-${updateId}`;
    return { ok: true, value: this.state.metricHistory.get(historyKey) ?? null };
  }

  getUpdateCounter(campaignId: number, metricId: number): ClarityResponse<number> {
    return { ok: true, value: this.state.metricUpdateCounters.get(`${campaignId}-${metricId}`) ?? 0 };
  }

  isContractPaused(): ClarityResponse<boolean> {
    return { ok: true, value: this.state.paused };
  }

  getAdmin(): ClarityResponse<string> {
    return { ok: true, value: this.state.admin };
  }

  checkIsAdmin(account: string): ClarityResponse<boolean> {
    return { ok: true, value: this.isAdmin(account) };
  }

  checkIsOracle(account: string): ClarityResponse<boolean> {
    return { ok: true, value: !!this.state.oracles.get(account) };
  }

  getMetricCounter(): ClarityResponse<number> {
    return { ok: true, value: this.state.metricCounter };
  }

  private isAdmin(account: string): boolean {
    return account === this.state.admin || !!this.state.admins.get(account);
  }
}

// Test setup
const accounts = {
  deployer: "deployer",
  admin: "admin_wallet",
  oracle: "oracle_wallet",
  campaignOwner: "owner_wallet",
  unauthorized: "unauth_wallet",
};

describe("ImpactMetrics Contract", () => {
  let contract: ImpactMetricsMock;

  beforeEach(() => {
    contract = new ImpactMetricsMock();
    vi.resetAllMocks();
  });

  it("should allow deployer to add admin", () => {
    const addAdmin = contract.addAdmin(accounts.deployer, accounts.admin);
    expect(addAdmin).toEqual({ ok: true, value: true });

    const isAdmin = contract.checkIsAdmin(accounts.admin);
    expect(isAdmin).toEqual({ ok: true, value: true });
  });

  it("should prevent non-admin from adding admin", () => {
    const addAdmin = contract.addAdmin(accounts.unauthorized, accounts.admin);
    expect(addAdmin).toEqual({ ok: false, value: 100 });
  });

  it("should allow admin to add oracle", () => {
    const addOracle = contract.addOracle(accounts.deployer, accounts.oracle);
    expect(addOracle).toEqual({ ok: true, value: true });

    const isOracle = contract.checkIsOracle(accounts.oracle);
    expect(isOracle).toEqual({ ok: true, value: true });
  });

  it("should prevent non-admin from adding oracle", () => {
    const addOracle = contract.addOracle(accounts.unauthorized, accounts.oracle);
    expect(addOracle).toEqual({ ok: false, value: 100 });
  });

  it("should allow campaign creation", () => {
    const createCampaign = contract.createCampaign(accounts.campaignOwner, "Test Campaign");
    expect(createCampaign.ok).toBe(true);
    const campaignId = createCampaign.value as number;

    const getCampaign = contract.getCampaign(campaignId);
    expect(getCampaign).toEqual({
      ok: true,
      value: expect.objectContaining({
        owner: accounts.campaignOwner,
        active: true,
        description: "Test Campaign",
      }),
    });
  });

  it("should allow campaign owner to add metric", () => {
    const createCampaign = contract.createCampaign(accounts.campaignOwner, "Test Campaign");
    const campaignId = createCampaign.value as number;

    const addMetric = contract.addMetric(
      accounts.campaignOwner,
      campaignId,
      "lives-saved",
      0,
      "Number of lives saved"
    );
    expect(addMetric.ok).toBe(true);
    const metricId = addMetric.value as number;

    const getMetric = contract.getMetric(campaignId, metricId);
    expect(getMetric).toEqual({
      ok: true,
      value: expect.objectContaining({
        metricType: "lives-saved",
        currentValue: 0,
        verified: false,
        description: "Number of lives saved",
      }),
    });

    const getHistory = contract.getMetricHistory(campaignId, metricId, 1);
    expect(getHistory).toEqual({
      ok: true,
      value: expect.objectContaining({
        value: 0,
        verifier: accounts.campaignOwner,
        notes: "Initial metric creation",
      }),
    });
  });

  it("should prevent unauthorized from adding metric", () => {
    const createCampaign = contract.createCampaign(accounts.campaignOwner, "Test Campaign");
    const campaignId = createCampaign.value as number;

    const addMetric = contract.addMetric(
      accounts.unauthorized,
      campaignId,
      "lives-saved",
      0,
      "Number of lives saved"
    );
    expect(addMetric).toEqual({ ok: false, value: 102 });
  });

  it("should allow oracle to update metric", () => {
    contract.addOracle(accounts.deployer, accounts.oracle);

    const createCampaign = contract.createCampaign(accounts.campaignOwner, "Test Campaign");
    const campaignId = createCampaign.value as number;

    const addMetric = contract.addMetric(
      accounts.campaignOwner,
      campaignId,
      "lives-saved",
      0,
      "Number of lives saved"
    );
    const metricId = addMetric.value as number;

    const updateMetric = contract.updateMetric(
      accounts.oracle,
      campaignId,
      metricId,
      100,
      "Verified update"
    );
    expect(updateMetric).toEqual({ ok: true, value: true });

    const getMetric = contract.getMetric(campaignId, metricId);
    expect(getMetric).toEqual({
      ok: true,
      value: expect.objectContaining({
        currentValue: 100,
        verified: true,
        verifier: accounts.oracle,
      }),
    });

    const getHistory = contract.getMetricHistory(campaignId, metricId, 2);
    expect(getHistory).toEqual({
      ok: true,
      value: expect.objectContaining({
        value: 100,
        verifier: accounts.oracle,
        notes: "Verified update",
      }),
    });
  });

  it("should prevent non-oracle from updating metric", () => {
    const createCampaign = contract.createCampaign(accounts.campaignOwner, "Test Campaign");
    const campaignId = createCampaign.value as number;

    const addMetric = contract.addMetric(
      accounts.campaignOwner,
      campaignId,
      "lives-saved",
      0,
      "Number of lives saved"
    );
    const metricId = addMetric.value as number;

    const updateMetric = contract.updateMetric(
      accounts.unauthorized,
      campaignId,
      metricId,
      100,
      "Unauthorized update"
    );
    expect(updateMetric).toEqual({ ok: false, value: 106 });
  });

  it("should prevent operations when paused", () => {
    contract.pauseContract(accounts.deployer);

    const createCampaign = contract.createCampaign(accounts.campaignOwner, "Test Campaign");
    expect(createCampaign).toEqual({ ok: false, value: 101 });

    const addOracle = contract.addOracle(accounts.deployer, accounts.oracle);
    expect(addOracle).toEqual({ ok: false, value: 101 });
  });

  it("should enforce history limit", () => {
    contract.addOracle(accounts.deployer, accounts.oracle);

    const createCampaign = contract.createCampaign(accounts.campaignOwner, "Test Campaign");
    const campaignId = createCampaign.value as number;

    const addMetric = contract.addMetric(
      accounts.campaignOwner,
      campaignId,
      "lives-saved",
      0,
      "Number of lives saved"
    );
    const metricId = addMetric.value as number;

    // Set counter to max -1 (since initial is 1)
    contract.state.metricUpdateCounters.set(`${campaignId}-${metricId}`, 50);

    const updateMetric = contract.updateMetric(
      accounts.oracle,
      campaignId,
      metricId,
      100,
      "Update exceeding limit"
    );
    expect(updateMetric).toEqual({ ok: false, value: 109 });
  });
});