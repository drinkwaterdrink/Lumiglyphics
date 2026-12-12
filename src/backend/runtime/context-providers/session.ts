import type { SpindleAPI } from 'lumiverse-spindle-types';
import type { ContextProposal, ContextSourcesConfig, ContextSourceReport } from '../../../shared/context-sources.js';
import { collectContextSources, optionalRpcReader } from './index.js';

/** Ephemeral status & proposal cache. There is no retained imported evidence to leak into a
 * different chat, overwrite a saved turn, or survive a source disable/wipe. */
export class ContextSourceSession {
  private pending = new Map<string, AbortController>();
  private proposals = new Map<string, { chatId: string; items: ContextProposal[] }>();
  dispose(): void {
    for (const userId of this.pending.keys()) this.cancel(userId);
    this.proposals.clear();
  }

  cancel(userId: string): void {
    this.pending.get(userId)?.abort();
    this.pending.delete(userId);
    this.proposals.delete(userId);
  }
  setProposals(userId: string, chatId: string, items: readonly ContextProposal[]): void {
    if (!items.length) {
      if (this.proposals.get(userId)?.chatId === chatId) this.proposals.delete(userId);
      return;
    }
    this.proposals.set(userId, { chatId, items: [...items] });
  }
  getProposals(userId: string, chatId: string): ContextProposal[] {
    const entry = this.proposals.get(userId);
    return entry && entry.chatId === chatId ? entry.items : [];
  }
  async refresh(spindle: SpindleAPI, config: ContextSourcesConfig | Promise<ContextSourcesConfig>, userId: string, chatId: string, requestId: string): Promise<ContextSourceReport | null> {
    this.cancel(userId);
    const abort=new AbortController();this.pending.set(userId,abort);
    try {
      const resolved=await config;
      if(abort.signal.aborted)return null;
      const results=await collectContextSources(optionalRpcReader(spindle),resolved,{userId,chatId},abort.signal);
      if(abort.signal.aborted || this.pending.get(userId)!==abort) return null;
      this.setProposals(userId, chatId, results.flatMap(e => e.proposal ? [e.proposal] : []));
      // Facts/names stay backend-only until a later explicit reference policy.
      return {chatId,requestId,sources:results.map(e=>e.status)};
    } catch(error) { if(abort.signal.aborted)return null;throw error; }
    finally { if(this.pending.get(userId)===abort)this.pending.delete(userId); }
  }
}
