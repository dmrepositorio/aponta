import { ForbiddenException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService, SafeUser } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async validateUser(
    email: string,
    password: string,
  ): Promise<SafeUser | null> {
    const user = await this.usersService.findByEmail(email);
    // Convite pendente (senha nula) nunca é lido como hash: mesma resposta de credencial inválida.
    if (!user || !user.password) {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return null;
    }

    if (!user.active) {
      throw new ForbiddenException(
        'Usuário inativo. Contate o administrador do sistema.',
      );
    }

    return this.usersService.toSafeUser(user);
  }

  async login(user: SafeUser): Promise<{ access_token: string }> {
    const payload = {
      sub: user.id,
      email: user.email,
      // @deprecated issue 560: role será removido do JWT após o lote 5b estar em produção.
      role: user.role,
      organizationId: user.organizationId,
      pv: user.passwordVersion,
    };
    return { access_token: this.jwtService.sign(payload) };
  }
}
