import { contentBody } from '../api/src/content/source';
import { setCoreContent } from './core/content';

// Core runs on the content release the server would publish now (PRD 7.4), as the app does after loading it.
const body = contentBody();
setCoreContent({ version: 1, sizes: body.sizes, formats: body.formats, templates: body.templates, layoutPreference: body.layoutPreference, packs: body.packs });
