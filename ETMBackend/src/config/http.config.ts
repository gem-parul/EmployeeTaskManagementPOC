import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class HttpConfig {
  readonly port: number;
  readonly frontendOrigin: string;

  constructor(config: ConfigService) {
    this.port = config.get<number>('PORT', 3000);
    this.frontendOrigin = config.getOrThrow<string>('FRONTEND_ORIGIN');
  }
}
