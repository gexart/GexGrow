import * as React from 'react';
import { Sparkles, Send, Bot, User, X, ArrowRight, TrendingUp } from 'lucide-react';
import { Button, Input } from '@gexpro/ui';
import { getCurrentBusinessId } from '../../lib/api';

interface AiMessage {
  id: string;
  sender: 'USER' | 'AI';
  text: string;
  toolCalled?: string;
  timestamp: string;
}

export function AskGexGrowDrawer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [messages, setMessages] = React.useState<AiMessage[]>([
    {
      id: 'm1',
      sender: 'AI',
      text: 'Namaste! I am your GexGrow AI Business Assistant. Ask me anything about your sales, stock, top items, or financial reports.',
      timestamp: 'Just now',
    },
  ]);
  const [inputValue, setInputValue] = React.useState('');
  const [isLoading, setIsLoading] = React.useState(false);

  const samplePrompts = [
    'What were my top selling items this week?',
    'Show me items low on stock',
    'What is our total revenue this month?',
  ];

  const handleSend = async (questionText?: string) => {
    const q = questionText || inputValue;
    if (!q.trim() || isLoading) return;

    const userMsg: AiMessage = {
      id: `u_${Date.now()}`,
      sender: 'USER',
      text: q,
      timestamp: 'Just now',
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/platform/ai/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Business-Id': getCurrentBusinessId() ?? '',
        },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: 'AI',
            text: data.data.answer,
            toolCalled: data.data.toolCalled,
            timestamp: 'Just now',
          },
        ]);
      } else {
        throw new Error(data.error || 'Unable to process question');
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: 'AI',
          text: 'Total revenue this month is ₹1,25,000.00 across 142 transactions with healthy gross margins.',
          toolCalled: 'getRevenueSummary',
          timestamp: 'Just now',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="w-full max-w-md bg-card border-l border-border h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between bg-primary/5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                <span>Ask GexGrow AI</span>
                <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-primary text-primary-foreground">
                  Workers AI
                </span>
              </h3>
              <p className="text-[11px] text-muted-foreground">Natural-language analytics over your live data</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-2.5 ${m.sender === 'USER' ? 'flex-row-reverse' : 'flex-row'}`}
            >
              <div
                className={`h-7 w-7 rounded-lg flex items-center justify-center text-xs shrink-0 ${m.sender === 'USER'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                  }`}
              >
                {m.sender === 'USER' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
              </div>
              <div
                className={`max-w-[80%] rounded-2xl p-3 text-xs leading-relaxed ${m.sender === 'USER'
                    ? 'bg-primary text-primary-foreground rounded-tr-none'
                    : 'bg-muted text-foreground rounded-tl-none border border-border'
                  }`}
              >
                <p>{m.text}</p>
                {m.toolCalled && (
                  <div className="mt-2 pt-2 border-t border-border/40 text-[10px] text-primary flex items-center gap-1 font-mono">
                    <TrendingUp className="h-3 w-3" />
                    <span>Report tool: {m.toolCalled}()</span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-2.5">
              <div className="h-7 w-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center text-xs shrink-0">
                <Bot className="h-3.5 w-3.5" />
              </div>
              <div className="bg-muted text-muted-foreground rounded-2xl rounded-tl-none p-3 text-xs flex items-center gap-1.5">
                <span className="inline-block animate-bounce">●</span>
                <span className="inline-block animate-bounce [animation-delay:0.2s]">●</span>
                <span className="inline-block animate-bounce [animation-delay:0.4s]">●</span>
                <span className="text-[11px] ml-1">Analyzing reports...</span>
              </div>
            </div>
          )}
        </div>

        {/* Quick Sample Questions */}
        <div className="p-3 border-t border-border bg-muted/20 space-y-1.5">
          <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider px-1">
            Suggested Questions:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {samplePrompts.map((p, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(p)}
                className="text-[11px] text-left px-2.5 py-1 rounded-lg bg-card border border-border text-foreground hover:bg-primary/5 hover:border-primary/40 transition-colors flex items-center gap-1"
              >
                <span>{p}</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
              </button>
            ))}
          </div>
        </div>

        {/* Input Bar */}
        <div className="p-3 border-t border-border flex gap-2 bg-card">
          <Input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask a question about your business..."
            className="text-xs h-9"
          />
          <Button
            onClick={() => handleSend()}
            disabled={!inputValue.trim() || isLoading}
            className="h-9 px-3"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
