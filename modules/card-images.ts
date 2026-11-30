import { addTemplate, defineNuxtModule } from "nuxt/kit";
import { resolve } from "node:path";
import { cardWidthExceptions } from "../scripts/card-images";

export default defineNuxtModule({
  setup(_, nuxt) {
    addTemplate({
      filename: "card-widths.json",
      write: true,
      getContents: async () => JSON.stringify(await cardWidthExceptions(resolve(nuxt.options.rootDir, nuxt.options.dir.public))),
    });
  },
});
