import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class HealthService {
  private readonly consumers = { commands: false };

  constructor(private readonly database: DataSource) {}

  setConsumerConnected(consumer: 'commands', connected: boolean): void {
    this.consumers[consumer] = connected;
  }

  async check(): Promise<{ service: string; status: 'ok' }> {
    if (!this.consumers.commands) {
      throw new ServiceUnavailableException('Product RabbitMQ consumers are unavailable');
    }

    try {
      await this.database.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException('Product database is unavailable');
    }

    return { service: 'sellgar.product.service', status: 'ok' };
  }
}
