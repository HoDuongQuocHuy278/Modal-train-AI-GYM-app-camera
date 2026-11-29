const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

/**
 * Lightweight Jest transformer for ESM packages (such as @nestjs/common v12 / @nestjs/swagger v12)
 * when running Jest under Node < 24.9 without native require(esm) in jest-runtime.
 */
module.exports = {
  getCacheKey(sourceText, sourcePath, options) {
    return crypto
      .createHash('md5')
      .update('v2')
      .update(sourceText)
      .update(sourcePath)
      .update(String(options?.configString || ''))
      .digest('hex');
  },
  process(sourceText, sourcePath) {
    const fileUrlLiteral = JSON.stringify(pathToFileURL(sourcePath).href);
    const rewritten = sourceText
      .replace(/\bimport\.meta\.url\b/g, fileUrlLiteral)
      .replace(/\b(?:const|let|var)\s+require\s*=/g, 'const _esmRequireUnused =');

    const transpiled = ts.transpileModule(rewritten, {
      fileName: sourcePath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2021,
        allowJs: true,
        esModuleInterop: true,
        allowSyntheticDefaultImports: true,
        sourceMap: false,
      },
    });
    return { code: transpiled.outputText };
  },
};
