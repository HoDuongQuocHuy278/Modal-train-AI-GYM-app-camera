const [major, minor] = process.versions.node.split('.').map(Number);
const supportsNativeRequireEsmInJest = major > 24 || (major === 24 && minor >= 9);

module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: supportsNativeRequireEsmInJest
    ? {
        '^.+\\.(t|j)s$': 'ts-jest',
      }
    : {
        '^.+\\.ts$': 'ts-jest',
        '^.+\\.js$': '<rootDir>/tests/nestjs-esm-transformer.cjs',
      },
  ...(supportsNativeRequireEsmInJest
    ? {}
    : {
        transformIgnorePatterns: [
          'node_modules/(?!(@nestjs|iterare|load-esm|file-type|strtok3|peek-readable|token-types|uint8array-extras)/)',
        ],
      }),
  collectCoverageFrom: ['**/*.(t|j)s'],
  coverageDirectory: './coverage',
  testEnvironment: 'node',
};
