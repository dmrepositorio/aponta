import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service';

export interface JwtPayload {
  sub: string;
  email: string;
  /** Versão da senha na emissão; token anterior à DMTE-551 não tem e vale como 0. */
  pv?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error(
        'JWT_SECRET is not set. Refusing to start with an undefined JWT verification secret.',
      );
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.usersService.findById(payload.sub);

    if (
      !user ||
      user.active === false ||
      (payload.pv ?? 0) !== (user.passwordVersion ?? 0)
    ) {
      throw new UnauthorizedException('User no longer exists');
    }

    // By returning fresh values from the DB, we ensure that if a user's role
    // or organization is changed while they have an active token, the new
    // permissions are enforced IMMEDIATELY.
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
    };
  }
}
