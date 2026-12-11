import {defineConfig} from 'vite';
import {webpackInlineLoaderCompat} from './vite-plugins/webpack-loader-compat.mjs';

// 库构建：CJS/ESM 源码打成 ESM + CJS 双格式，供不同消费方使用。
export default defineConfig({
    // @why 源码含 webpack inline loader，Rolldown 不认，需解析层翻译。
    plugins: [webpackInlineLoaderCompat()],
    build: {
        lib: {
            entry: 'src/index.js',
            formats: ['es', 'cjs'],
            fileName: (format) => 'storage.' + (format === 'es' ? 'mjs' : 'cjs')
        },
        rollupOptions: {
            // @why 依赖全部 external，交给消费方解析，避免重复实例与 webpack 专用 loader 被打包。
            external: ["@babel/runtime","@turbowarp/nanolog","arraybuffer-loader","base64-js","cross-fetch","worker-loader"]
        }
    }
});
