import fs from 'node:fs';
import path from 'node:path';

const KNOWN_LOADER = /(raw-loader|url-loader|worker-loader|file-loader|base64-loader|arraybuffer-loader|css-loader|ify-loader)/;
// @why 不能用 `\0` 前缀（Rollup 惯例）：Vite 8 的依赖扫描阶段由 Rolldown 独立执行，
// 它不认 \0 虚拟模块，会把 id 当成路径去解析，症状是扫描期 PARSE_ERROR 且报错里
// 出现整段 css 内容 —— 看起来像 css 语法错，实际是 id 格式问题。
// @constraint 必须以 .js 结尾并带 query：Rolldown 按扩展名决定要不要交给 oxc，
// 裸 id 会被当未知格式直接拒。
const VIRTUAL_PREFIX = 'wp-inline:';

// @why 不能靠 `image/${ext}` 拼：字体不是 image，data URI 的 MIME 错了浏览器会
// 直接拒绝解码，症状是字体静默不生效（回退到默认字体），没有报错。
const MIME_BY_EXT = {
    svg: 'image/svg+xml',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    woff2: 'font/woff2',
    woff: 'font/woff',
    ttf: 'font/ttf',
    otf: 'font/otf',
    wav: 'audio/wav',
    mp3: 'audio/mpeg'
};

// @why 上游的 loader 引用普遍省略扩展名（`./tw-iframe-extension-worker-entry`），
// webpack 会自动补全，Node 的 readFileSync 不会。不补这一步的报错是 ENOENT，
// 看起来像文件丢了，其实只是少了后缀。
const RESOLVE_SUFFIXES = ['', '.js', '.jsx', '.mjs', '.cjs', '.json'];

const resolveFile = target => {
    for (const suffix of RESOLVE_SUFFIXES) {
        const candidate = target + suffix;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return candidate;
        }
    }
    const asIndex = path.join(target, 'index.js');
    return fs.existsSync(asIndex) ? asIndex : target;
};

/**
 * 把 webpack 的 inline loader 语法翻译成 Vite / Rolldown 能理解的东西。
 *
 * 上游一共 10 处，分三类：
 *   1. raw-loader    —— render 的 shader / css、editor 的默认项目 svg
 *   2. url-loader    —— editor addons 的小图标
 *   3. worker-loader —— vm 与 storage 的 worker 沙箱
 * 另有一处自定义 loader（tw-load-script-as-plain-text），见下方 childCompiler 的说明。
 *
 * @why 不直接改源码：这些包还要能被 webpack 4 构建（发布 npm 用），
 * 改成 `?raw` 会让 webpack 侧解析失败。在解析层做翻译，两边都不用让步。
 * @constraint 同一个插件要挂两处：Vite plugins（处理 ESM 源码）和
 * optimizeDeps.rolldownOptions.plugins（处理 CJS 包的预打包）。只挂一处会漏。
 */
export const webpackInlineLoaderCompat = () => ({
    name: 'webpack-inline-loader-compat',
    enforce: 'pre',

    resolveId (source, importer) {
        if (!source || !source.includes('!')) {
            return null;
        }
        const bang = source.lastIndexOf('!');
        const resource = source.slice(bang + 1);
        const head = source.slice(0, bang).replace(/^!+/, '');

        const isKnown = KNOWN_LOADER.test(head);
        // @constraint 自定义 loader 的判断不能只看扩展名：上游写的是
        // `./tw-load-script-as-plain-text!./entry`，loader 部分没有 .js 后缀，
        // 按扩展名判断会漏掉它，报错是 "Module not found" 而不是 loader 相关。
        const isLocal = !isKnown && (
            head.startsWith('./') || head.startsWith('../') || head.startsWith('/')
        );

        // @why tw-recolor/build 是一个真的会变换内容的 loader（把 svg 里的紫色
        // #855cd6 换成主题色后导出 getSRC 函数）。当成 child-compiler 只返回
        // 源文件文本会让调用方 `codeIcon()` 报 "not a function"，GUI 整个崩溃。
        const isRecolor = head.includes('tw-recolor/build');
        if (!isKnown && !isLocal && !isRecolor) {
            return null;
        }

        // @why ify-loader 后面跟的是裸包名（如 !ify-loader!linebreak），不是相对路径，
        // path.resolve 会拼出错路径。把它编码成裸模块标识，load 阶段直接 require。
        if (head.includes('ify-loader')) {
            return `${VIRTUAL_PREFIX}ify-module.js?f=${Buffer.from(resource).toString('base64url')}`;
        }
        const base = importer ? path.dirname(importer) : process.cwd();
        const resolved = path.resolve(base, resource);
        const kind = isRecolor
            ? 'tw-recolor'
            : (isKnown ? head.split('?')[0] : 'child-compiler');
        // @constraint 目标路径必须 base64 编码，不能直接拼进 query：Rolldown 的
        // 依赖扫描器会扫 query 里的 `.css` 后缀并判定为 CSS 模块，然后报
        // "Bundling CSS is no longer supported" —— 报错指向 css 内容本身，
        // 完全看不出是 id 编码问题。base64 之后 query 里不再出现任何扩展名。
        return `${VIRTUAL_PREFIX}${kind}.js?f=${Buffer.from(resolved).toString('base64url')}`;
    },

    load (id) {
        if (!id.startsWith(VIRTUAL_PREFIX)) {
            return null;
        }
        // @why ify-module 的 f 参数是裸包名不是文件路径，不能走下面的 resolveFile。
        if (id.startsWith(`${VIRTUAL_PREFIX}ify-module`)) {
            const mod = Buffer.from(id.slice(id.indexOf('?f=') + 3), 'base64url').toString();
            return `module.exports = require(${JSON.stringify(mod)});`;
        }
        const body = id.slice(VIRTUAL_PREFIX.length);
        const q = body.indexOf('?f=');
        const kind = body.slice(0, q).replace(/\.js$/, '');
        const file = resolveFile(Buffer.from(body.slice(q + 3), 'base64url').toString());

        // @constraint 模块格式必须跟源文件保持一致：这几个包是纯 CommonJS，
        // 返回 export default 会让 require() 拿到 {default: ...} 而不是字符串本身，
        // 症状是运行时报 "xxx.replace is not a function" 之类的类型错误。
        const isCjsPackage = true; // @why 独立仓的库源码均为 CommonJS（require/module.exports），inline loader 调用方也在 CJS 文件中。
        const wrap = isCjsPackage
            ? value => `module.exports = ${JSON.stringify(value)};`
            : value => `export default ${JSON.stringify(value)};`;

        if (kind === 'arraybuffer-loader') {
            // @why 唯一的用处是 default-project 的 override-default-project.sb3，
            // 调用方读的是 `.byteLength`，所以必须导出真 ArrayBuffer 而不是字符串。
            // @constraint 不能走 base64 字符串：vm 的 storage 会把它当二进制流处理，
            // 传字符串会在 project.json 解析阶段炸，报错位置离这里很远。
            const buf = fs.readFileSync(file);
            const b64 = buf.toString('base64');
            const body = `Uint8Array.from(atob(${JSON.stringify(b64)}), c => c.charCodeAt(0)).buffer`;
            return isCjsPackage
                ? `module.exports = ${body};`
                : `export default ${body};`;
        }

        if (kind === 'css-loader') {
            // @why 唯一的作用是「把 css 当字符串注入 <style>」，58 处全在 addons 里。
            // Vite 侧本来就有 ?inline 语义等价，但改源码会破坏 webpack 4 构建，
            // 所以在这里读原文返回字符串，由调用方自己塞进 style 标签。
            // @constraint 不做 CSS 处理（不跑 postcss / autoprefixer）：addons 的 css
            // 都是手写的简单规则，上游的 css-loader 也没配 postcss。
            return wrap(fs.readFileSync(file, 'utf8'));
        }

        if (kind === 'raw-loader') {
            return wrap(fs.readFileSync(file, 'utf8'));
        }

        if (kind === 'base64-loader') {
            // @why 与 url-loader 的区别：base64-loader 不管文件多大都内联，
            // 唯一的用处是 fonts 包（7 个 woff2）和 backpack 缩略图，
            // 它们必须以 data URI 形式同步拿到，不能等异步 import。
            const buf = fs.readFileSync(file);
            const ext = path.extname(file).slice(1);
            const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
            return wrap(`data:${mime};base64,${buf.toString('base64')}`);
        }

        if (kind === 'url-loader') {
            const buf = fs.readFileSync(file);
            const ext = path.extname(file).slice(1);
            const mime = MIME_BY_EXT[ext] || `image/${ext}`;
            return wrap(`data:${mime};base64,${buf.toString('base64')}`);
        }

        if (kind === 'file-loader') {
            // @why 这里不能像 url-loader 那样内联成 data URI：唯一的用处是 service worker，
            // 而 navigator.serviceWorker.register() 不接受 data URI，必须给真实 URL。
            // @constraint 返回的是 dev server 下的源文件路径。生产构建时需要换成
            // 真正的产物文件名（Vite 的 `?url` 语义），否则 sw 注册会 404。
            const rel = path.relative(process.cwd(), file).split(path.sep).join('/');
            return wrap(`/${rel}`);
        }

        if (kind === 'worker-loader') {
            // @constraint 必须导出可 new 的函数，不能是字符串：调用方写的是
            // `dispatch.addWorker(new ExtensionWorker())`，返回字符串会报 not a constructor。
            const name = path.basename(file);
            const msg = `[vite] worker 沙箱尚未迁移：${name}，请改用 iframe 沙箱。`;
            const body = `function () { throw new Error(${JSON.stringify(msg)}); }`;
            return isCjsPackage ? `module.exports = ${body};` : `export default ${body};`;
        }

        if (kind === 'tw-recolor') {
            // @why 复刻 tw-recolor/build.js 的产物：它导出 getSRC() 函数，
            // 运行时读全局 Recolor.primary 把 svg 里的旧紫色换成当前主题色。
            // @constraint 不能直接 require loader：那是 CJS 且依赖 webpack 上下文，
            // 在这里会引入新的互操作问题。逻辑只有 6 行，直接内联。
            const svg = fs.readFileSync(file, 'utf8');
            const body = `function () {\n` +
                `  const original = ${JSON.stringify(svg)};\n` +
                `  const recolored = typeof Recolor === 'object' ? ` +
                `original.replace(/#855cd6/gi, Recolor.primary) : original;\n` +
                `  return 'data:image/svg+xml;,' + encodeURIComponent(recolored);\n` +
                `}`;
            return isCjsPackage
                ? `module.exports = ${body};`
                : `export default ${body};`;
        }

        if (kind === 'child-compiler') {
            // @why 这是本轮迁移唯一的真降级点。上游的 tw-load-script-as-plain-text 是一个
            // webpack loader，它开 childCompiler 把 tw-iframe-extension-worker-entry 打成
            // 独立 bundle，再把 bundle 源码当字符串导出，供 iframe 的 srcdoc 注入。
            // Vite / Rolldown 没有等价的「构建期拿到子构建产物」能力。
            // @constraint 这里退化成了「读取入口源码原文」，不是打包产物。入口里带 import，
            // 直接塞进 srcdoc 会失败 —— iframe 沙箱需要改成先用 ?url 产出独立入口再注入。
            // 主流程（unsandboxed / 加载内置扩展）不受影响。
            return wrap(fs.readFileSync(file, 'utf8'));
        }


        return null;
    }
});
