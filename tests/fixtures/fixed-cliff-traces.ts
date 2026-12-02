// Fixed facilities are active from tick zero. These same-seed snapshots cover
// unattended foreground play, two offline rounds, and default event choices.
export const fixedCliffTraces: Record<
  number,
  {
    a90: string;
    off: string;
    idle180: string;
    hash: string;
    pills: number;
  }
> = {
  '0': {
    a90: '556ce507d763a21eb681d583576f95e304393c302c1df65cfc148bfa203e01e7',
    off: 'e85bf634511cca66e22270094aefc425f4f168fa8d008bf65d01c3074dbd1346',
    idle180: '0232bfd15d6e9d8b75f4d5e8ecc8aa22e83608b691e6c09db33e2df9a464a944',
    hash: '4c02121e05d10f2b8dab283780047995ba59c08f326e4082c16a9242c603e74a',
    pills: 24,
  },
  '7': {
    a90: '07439cbe860d90ac47d2b5e86e655ebc02045a5d91a6d17f93bb8ddafd14d82a',
    off: '8191c0e982c1d4e8dd490a296a044f4893aacf3c0a50dd17d2ab84732268c6f2',
    idle180: 'dc61838a36fab11f8bc1aeeb18a45c265172c2210ce56ba49607bb9e29794a5e',
    hash: '7feda7b9c362e4712b1f9c6b7863833e4075427c6a86144bbeed6674e7fac1ba',
    pills: 17,
  },
  '42': {
    a90: 'e1dd3705b0b57ca6cdd66c3ee1626747ec5f3dce503be2761ff75b1bfb4a0e7d',
    off: '6b0d0151012517877e930f6788bac6cf600ecb1e0c084684ce62cb8f915f6a38',
    idle180: 'f9345c5475eaad117fbad9b9423aa1f1787f63c0b90e16057db6caa49e300481',
    hash: '95b54ef693a8c666a4f077dc29378eb2ea3f5e5512330091c11fe1bceef4634c',
    pills: 17,
  },
};
