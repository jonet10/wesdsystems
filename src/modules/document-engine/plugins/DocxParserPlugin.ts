import { DocumentParser, DocumentEngine, DocumentPlugin } from '../core/interfaces';
import { DocumentAST, ASTNode, BlockNode, TextNode, ImageNode, TableNode, TableRowNode, TableCellNode } from '../types/ast';
import mammoth from 'mammoth';
import { GeminiTranslationService } from './geminiTranslationService';

export class DocxParserPlugin implements DocumentPlugin {
  name = 'DocxParserPlugin';
  version = '1.0.0';

  initialize(engine: DocumentEngine): void {
    engine.registerParser(new DocxParser());
  }
}

export class DocxParser implements DocumentParser {
  sourceFormat = 'docx';

  async parse(fileData: ArrayBuffer | Buffer | Blob, apiKey?: string): Promise<DocumentAST> {
    let arrayBuffer: ArrayBuffer;
    
    if (fileData instanceof Blob) {
      arrayBuffer = await fileData.arrayBuffer();
    } else if (fileData instanceof Buffer) {
      arrayBuffer = fileData.buffer.slice(fileData.byteOffset, fileData.byteOffset + fileData.byteLength);
    } else {
      arrayBuffer = fileData;
    }

    // Convert DOCX to HTML using mammoth
    const result = await mammoth.convertToHtml({ arrayBuffer });
    const htmlString = result.value; 

    // Use the Gemini Translation Service
    // ⚠️ La clé API ne doit plus jamais provenir de import.meta.env (exposition navigateur).
    // Elle est fournie par l'Edge Function `ai-partner-suggestion` côté serveur.
    // Si la clé fournie est manquante, l'opération échouera de façon sécurisée.
    if (!apiKey) {
      throw new Error("Clé API Gemini manquante. La clé doit être configurée sur l'Edge Function `ai-partner-suggestion` (Supabase secrets).");
    }
    
    const translationService = new GeminiTranslationService(apiKey);
    const ast = await translationService.translateHtmlToAST(htmlString);
    
    return ast as DocumentAST;
  }
}
