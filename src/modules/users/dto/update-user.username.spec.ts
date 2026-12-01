import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { UpdateUserDto } from './update-user.dto';

const errorsFor = async (username: string) =>
  validate(plainToInstance(UpdateUserDto, { username }));

describe('UpdateUserDto.username', () => {
  it('aceita um nome reservado (o serviço só o recusa quando muda)', async () => {
    expect(await errorsFor('administrador.zuno')).toHaveLength(0);
  });

  it('normaliza antes de validar', async () => {
    const dto = plainToInstance(UpdateUserDto, { username: ' @Joao.Macamo ' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.username).toBe('joao.macamo');
  });

  it.each(['jo', '1joao', 'joao..m', 'joao.'])(
    'recusa o formato de %p',
    async (username) => {
      expect(await errorsFor(username)).toHaveLength(1);
    },
  );
});
