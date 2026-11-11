'use client';

// Note Taking (note_taking.new_note_url no manifest): página de anotações
// rápidas. As notas ficam SOMENTE neste dispositivo (localStorage) — sem
// envio ao servidor, sem tokens, sem dados sensíveis. Em ChromeOS o app
// participa do fluxo "nova nota" do sistema via navigator.newNote().

import { useEffect, useState } from 'react';
import { Clipboard, NotebookPen, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supportsNewNote } from '@/lib/pwa-advanced';

const NOTES_KEY = 'nutriguards_quick_notes';

interface QuickNote {
  id: string;
  text: string;
  createdAt: string;
}

function readNotes(): QuickNote[] {
  try {
    const raw = window.localStorage.getItem(NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeNotes(notes: QuickNote[]): void {
  try {
    window.localStorage.setItem(NOTES_KEY, JSON.stringify(notes.slice(0, 100)));
  } catch {
    // localStorage indisponível (modo privado/quota): a nota fica na tela
  }
}

export default function QuickNotePage() {
  const [text, setText] = useState('');
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [systemNote] = useState(() => supportsNewNote());

  useEffect(() => {
    setNotes(readNotes());
  }, []);

  const save = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const note: QuickNote = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    const next = [note, ...notes].slice(0, 100);
    setNotes(next);
    writeNotes(next);
    setText('');
  };

  const remove = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    writeNotes(next);
  };

  const copy = async (note: QuickNote) => {
    try {
      await navigator.clipboard.writeText(note.text);
      setCopiedId(note.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // clipboard indisponível — ignora
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <NotebookPen className="h-6 w-6 text-primary" />
          Anotações rápidas
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Notas salvas apenas neste dispositivo
          {systemNote ? ' · integração com o app de notas do ChromeOS ativa' : ''}.
        </p>
      </div>

      <div className="space-y-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save();
          }}
          placeholder="Escreva uma anotação rápida… (Ctrl+Enter para salvar)"
          className="min-h-28 w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <div className="flex justify-end">
          <Button variant="gradient" size="sm" disabled={!text.trim()} onClick={save}>
            Salvar nota
          </Button>
        </div>
      </div>

      {notes.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Nenhuma nota ainda. As notas salvas aparecem aqui.
        </p>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li
              key={note.id}
              className="rounded-xl border border-border bg-card p-3 shadow-sm"
            >
              <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                {note.text}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {new Date(note.createdAt).toLocaleString('pt-BR')}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs"
                    onClick={() => copy(note)}
                  >
                    <Clipboard className="mr-1 h-3.5 w-3.5" />
                    {copiedId === note.id ? 'Copiada!' : 'Copiar'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive"
                    onClick={() => remove(note.id)}
                    title="Excluir nota"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
