import "node:module";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
var vite_config_default = defineConfig({
	plugins: [vue()],
	test: {
		environment: "happy-dom",
		include: ["tests/**/*.test.js"]
	}
});
//#endregion
export { vite_config_default as default };

//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidml0ZS5jb25maWcuanMiLCJuYW1lcyI6W10sInNvdXJjZXMiOlsiRDovS1VMSUFIIFBVTiBLVUxJQUggTEFIL1BvcnRvIFByb2plY3QvVGVuZ2dhdC92aXRlLmNvbmZpZy5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tICd2aXRlJ1xyXG5pbXBvcnQgdnVlIGZyb20gJ0B2aXRlanMvcGx1Z2luLXZ1ZSdcclxuXHJcbmV4cG9ydCBkZWZhdWx0IGRlZmluZUNvbmZpZyh7XHJcbiAgcGx1Z2luczogW3Z1ZSgpXSxcclxuICB0ZXN0OiB7XHJcbiAgICBlbnZpcm9ubWVudDogJ2hhcHB5LWRvbScsXHJcbiAgICBpbmNsdWRlOiBbJ3Rlc3RzLyoqLyoudGVzdC5qcyddLFxyXG4gIH0sXHJcbn0pXHJcbiJdLCJtYXBwaW5ncyI6Ijs7O0FBR0EsSUFBQSxzQkFBZSxhQUFhO0NBQzFCLFNBQVMsQ0FBQyxJQUFJLENBQUM7Q0FDZixNQUFNO0VBQ0osYUFBYTtFQUNiLFNBQVMsQ0FBQyxvQkFBb0I7Q0FDaEM7QUFDRixDQUFDIn0=