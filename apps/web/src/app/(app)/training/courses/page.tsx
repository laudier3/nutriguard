'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Search, GraduationCap, Clock, Users, Play, Star, BookOpen, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const mockCourses = [
  { id: '1', title: 'Boas Práticas de Fabricação (BPF)', category: 'Segurança Alimentar', duration: 240, modulesCount: 8, enrollmentsCount: 145, status: 'PUBLISHED', thumbnail: null, rating: 4.8 },
  { id: '2', title: 'HACCP - Análise de Perigos', category: 'Segurança Alimentar', duration: 360, modulesCount: 12, enrollmentsCount: 98, status: 'PUBLISHED', thumbnail: null, rating: 4.9 },
  { id: '3', title: 'Higiene e Manipulação de Alimentos', category: 'Higiene', duration: 120, modulesCount: 5, enrollmentsCount: 234, status: 'PUBLISHED', thumbnail: null, rating: 4.7 },
  { id: '4', title: 'Rotulagem Nutricional - RDC 429', category: 'Legislação', duration: 180, modulesCount: 6, enrollmentsCount: 67, status: 'PUBLISHED', thumbnail: null, rating: 4.6 },
  { id: '5', title: 'Gestão de Fornecedores', category: 'Gestão', duration: 90, modulesCount: 4, enrollmentsCount: 0, status: 'DRAFT', thumbnail: null, rating: 0 },
  { id: '6', title: 'Auditoria Interna', category: 'Qualidade', duration: 200, modulesCount: 7, enrollmentsCount: 45, status: 'PUBLISHED', thumbnail: null, rating: 4.5 },
];

export default function CoursesPage() {
  const [search, setSearch] = useState('');
  const router = useRouter();

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold text-foreground">Treinamentos</h1><p className="text-muted-foreground mt-1">Cursos, vídeos e certificações</p></div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push('/training/enrollments')}><BookOpen className="h-4 w-4 mr-1" /> Meus Cursos</Button>
          <Button variant="outline" size="sm" onClick={() => router.push('/training/certificates')}><Star className="h-4 w-4 mr-1" /> Certificados</Button>
          <Button variant="gradient" size="sm" onClick={() => router.push('/training/courses/new')}><Plus className="h-4 w-4 mr-2" /> Novo Curso</Button>
        </div>
      </div>

      <Card><CardContent className="p-4">
        <Input placeholder="Buscar cursos..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
      </CardContent></Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {mockCourses.map((course, i) => (
          <motion.div key={course.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="hover:shadow-lg transition-all cursor-pointer group overflow-hidden" onClick={() => router.push(`/training/courses/${course.id}`)}>
              {/* Thumbnail area */}
              <div className="h-32 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 flex items-center justify-center relative">
                <GraduationCap className="h-12 w-12 text-primary/40" />
                {course.status === 'DRAFT' && (
                  <span className="absolute top-2 right-2 text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500">Rascunho</span>
                )}
              </div>
              <CardContent className="p-4">
                <p className="text-xs text-primary font-medium mb-1">{course.category}</p>
                <h3 className="text-sm font-semibold text-foreground mb-2">{course.title}</h3>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {Math.floor(course.duration / 60)}h{course.duration % 60 > 0 ? `${course.duration % 60}min` : ''}</span>
                  <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" /> {course.modulesCount} módulos</span>
                  {course.enrollmentsCount > 0 && <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {course.enrollmentsCount}</span>}
                </div>
                {course.rating > 0 && (
                  <div className="flex items-center gap-1 mt-2 text-xs">
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                    <span className="text-foreground font-medium">{course.rating.toFixed(1)}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
