// Imported FIRST by the widget entry: ES modules run in import order, so this flips the switch before the language and unit modules read their saved values.
import { store } from '../lib/store'
store.off = true
