import {defineConfig} from 'vite';

// 库构建：CJS/ESM 源码打成 ESM + CJS 双格式，供不同消费方使用。
export default defineConfig({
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
