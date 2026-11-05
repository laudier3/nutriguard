import { Module } from '@nestjs/common';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ConfigService } from '../../config/config.service';
import { AffiliatesModule } from '../affiliates/affiliates.module';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        secret: config.get('jwtSecret'),
        signOptions: {
          expiresIn: config.get('jwtAccessExpiration') as any,
        },
      }),
      inject: [ConfigService],
    }),
    AffiliatesModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: OAuth2Client,
      // Com client secret e redirect URI, o mesmo client serve aos dois fluxos:
      // GIS (verifyIdToken) e OAuth redirect (getToken no callback).
      useFactory: (config: ConfigService) =>
        new OAuth2Client(
          config.get('googleClientId') || undefined,
          config.get('googleClientSecret') || undefined,
          config.get('googleRedirectUri') || undefined,
        ),
      inject: [ConfigService],
    },
  ],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
