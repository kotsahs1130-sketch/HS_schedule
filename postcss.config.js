import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

/** Converts modern `rgb(r g b / a)` notation to `rgba(r, g, b, a)` for Chrome 49–64 smartboards */
const legacyRgbaPlugin = () => ({
  postcssPlugin: 'legacy-rgba-fallback',
  Declaration(decl) {
    if (decl.value && decl.value.includes('rgb(') && decl.value.includes('/')) {
      decl.value = decl.value.replace(
        /rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([^)]+)\)/g,
        'rgba($1, $2, $3, $4)',
      );
    }
  },
});
legacyRgbaPlugin.postcss = true;

export default {
  plugins: [tailwindcss(), legacyRgbaPlugin(), autoprefixer()],
};
