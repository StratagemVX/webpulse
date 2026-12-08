export interface ServerWorkspaceItem {
  id: string;
  title: string;
  region: string;
  category: 'telemetry-node' | 'media-stream' | 'edge-cluster' | 'sync-job';
  severity: 'nominal' | 'elevated' | 'critical';
  value: number;
  updatedAt: number;
  version: number;
  auditTrail: Array<{ ts: number; actor: string; note: string; hash: string }>;
  telemetryHistory: number[];
}

class ServerDataStore {
  private version = 12;
  private items: ServerWorkspaceItem[] = [];
  private processedIdempotencyKeys = new Map<string, { itemId: string; version: number; timestamp: number }>();

  constructor() {
    this.seed();
  }

  private seed() {
    const now = Date.now();
    const seeds: Array<Omit<ServerWorkspaceItem, 'auditTrail' | 'telemetryHistory' | 'updatedAt' | 'version'>> = [
      { id: 'wp-node-us-east', title: 'US-East Edge Gateway', region: 'iad-01', category: 'telemetry-node', severity: 'nominal', value: 42.6 },
      { id: 'wp-node-eu-west', title: 'EU-West Transit Relay', region: 'fra-02', category: 'telemetry-node', severity: 'elevated', value: 78.4 },
      { id: 'wp-stream-4k-a', title: 'Adaptive Video Pipeline A', region: 'sin-01', category: 'media-stream', severity: 'nominal', value: 64.2 },
      { id: 'wp-cluster-edge-1', title: 'Compute Offload Mesh 01', region: 'blr-01', category: 'edge-cluster', severity: 'nominal', value: 31.9 },
      { id: 'wp-sync-ledger', title: 'Delta State Synchronizer', region: 'sjc-03', category: 'sync-job', severity: 'nominal', value: 53.1 },
      { id: 'wp-node-ap-south', title: 'AP-South Cellular Bridge', region: 'bom-01', category: 'telemetry-node', severity: 'critical', value: 91.8 },
      { id: 'wp-stream-4k-b', title: 'Telemetry Snapshot Feed', region: 'lon-01', category: 'media-stream', severity: 'nominal', value: 47.5 },
      { id: 'wp-cluster-edge-2', title: 'Worker Cache Replicator', region: 'tok-02', category: 'edge-cluster', severity: 'elevated', value: 69.7 },
    ];

    this.items = seeds.map((seed, idx) => ({
      ...seed,
      updatedAt: now - idx * 12000,
      version: idx + 1,
      auditTrail: Array.from({ length: 18 }, (_, step) => ({
        ts: now - step * 30000,
        actor: step % 2 === 0 ? 'autoscaler-daemon' : 'edge-probe-agent',
        note: `Rolling integrity checkpoint #${100 + step} verified across ${seed.region} mesh link with checksum validation`,
        hash: `${seed.id}-${step}-${(idx + 7) * 9973}`,
      })),
      telemetryHistory: Array.from({ length: 48 }, (_, t) =>
        Number((seed.value + Math.sin(t * 0.4 + idx) * 11.5).toFixed(2))
      ),
    }));
  }

  public getVersion(): number {
    return this.version;
  }

  public getItems(): ServerWorkspaceItem[] {
    return this.items;
  }

  public getFeedPayload(mode: 'full' | 'compact' | 'delta', sinceVersion = 0) {
    const currentVersion = this.version;
    if (mode === 'delta') {
      const changed = this.items.filter((item) => item.version > sinceVersion);
      return {
        mode,
        version: currentVersion,
        sinceVersion,
        records: changed.map((item) => ({
          id: item.id,
          title: item.title,
          region: item.region,
          category: item.category,
          severity: item.severity,
          value: item.value,
          updatedAt: item.updatedAt,
          version: item.version,
          source: 'server' as const,
        })),
      };
    }

    if (mode === 'compact') {
      return {
        mode,
        version: currentVersion,
        records: this.items.map((item) => ({
          id: item.id,
          title: item.title,
          region: item.region,
          category: item.category,
          severity: item.severity,
          value: item.value,
          updatedAt: item.updatedAt,
          version: item.version,
          source: 'server' as const,
        })),
      };
    }

    // Full mode includes verbose telemetry arrays & full audit trail for realistic bandwidth testing
    return {
      mode: 'full' as const,
      version: currentVersion,
      records: this.items.map((item) => ({
        id: item.id,
        title: item.title,
        region: item.region,
        category: item.category,
        severity: item.severity,
        value: item.value,
        updatedAt: item.updatedAt,
        version: item.version,
        source: 'server' as const,
        metadata: {
          auditTrail: item.auditTrail,
          telemetryHistory: item.telemetryHistory,
          diagnosticsDump: `Full telemetry diagnostic stream for ${item.id} in ${item.region}`.repeat(6),
        },
      })),
    };
  }

  public applyMutation(input: {
    idempotencyKey?: string;
    id?: string;
    title?: string;
    region?: string;
    category?: ServerWorkspaceItem['category'];
    severity?: ServerWorkspaceItem['severity'];
    value?: number;
  }) {
    if (input.idempotencyKey && this.processedIdempotencyKeys.has(input.idempotencyKey)) {
      const existing = this.processedIdempotencyKeys.get(input.idempotencyKey)!;
      const found = this.items.find((it) => it.id === existing.itemId);
      return {
        deduplicated: true,
        version: existing.version,
        item: found,
      };
    }

    this.version += 1;
    const now = Date.now();
    const targetId = input.id || `wp-mut-${now.toString(36)}`;
    const existingIndex = this.items.findIndex((it) => it.id === targetId);

    if (existingIndex >= 0) {
      const current = this.items[existingIndex];
      const updated: ServerWorkspaceItem = {
        ...current,
        title: input.title ?? current.title,
        region: input.region ?? current.region,
        severity: input.severity ?? current.severity,
        value: typeof input.value === 'number' ? input.value : Number((current.value + 3.2).toFixed(1)),
        updatedAt: now,
        version: this.version,
        auditTrail: [
          {
            ts: now,
            actor: 'client-sync',
            note: `Synchronized state update (v${this.version})`,
            hash: `${targetId}-${this.version}`,
          },
          ...current.auditTrail.slice(0, 17),
        ],
      };
      this.items[existingIndex] = updated;
      if (input.idempotencyKey) {
        this.processedIdempotencyKeys.set(input.idempotencyKey, {
          itemId: updated.id,
          version: this.version,
          timestamp: now,
        });
      }
      return { deduplicated: false, version: this.version, item: updated };
    }

    const created: ServerWorkspaceItem = {
      id: targetId,
      title: input.title || `Edge Node ${targetId.slice(-4).toUpperCase()}`,
      region: input.region || 'global-01',
      category: input.category || 'sync-job',
      severity: input.severity || 'nominal',
      value: typeof input.value === 'number' ? input.value : 55.0,
      updatedAt: now,
      version: this.version,
      auditTrail: [
        {
          ts: now,
          actor: 'client-sync',
          note: `Created via adaptive mutation queue (v${this.version})`,
          hash: `${targetId}-${this.version}`,
        },
      ],
      telemetryHistory: Array.from({ length: 24 }, (_, i) => Number((50 + Math.cos(i) * 8).toFixed(2))),
    };

    this.items = [created, ...this.items].slice(0, 32);
    if (input.idempotencyKey) {
      this.processedIdempotencyKeys.set(input.idempotencyKey, {
        itemId: created.id,
        version: this.version,
        timestamp: now,
      });
    }
    return { deduplicated: false, version: this.version, item: created };
  }

  public tickDrift() {
    this.version += 1;
    const now = Date.now();
    const target = this.items[now % this.items.length];
    if (target) {
      const delta = (Math.random() - 0.48) * 6.5;
      target.value = Number(Math.max(5, Math.min(99, target.value + delta)).toFixed(1));
      target.severity = target.value > 85 ? 'critical' : target.value > 70 ? 'elevated' : 'nominal';
      target.updatedAt = now;
      target.version = this.version;
      target.telemetryHistory = [...target.telemetryHistory.slice(1), target.value];
    }
  }
}

export const serverStore = new ServerDataStore();
