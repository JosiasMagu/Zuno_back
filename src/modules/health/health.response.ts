/** O processo está vivo. */
export class LivenessStatus {
  /** @example 'ok' */
  status!: string;

  uptimeSeconds!: number;
}

/** O serviço consegue servir tráfego: a base de dados responde. */
export class ReadinessStatus extends LivenessStatus {
  /** @example 'ok' */
  database!: string;

  /** Quanto demorou a base a responder. */
  latencyMs!: number;
}
