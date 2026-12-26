import type { StudyCategory, StudyNote } from "./types";
import { note as m01_1 } from "./system-design/01-m01-1-tcp-tls-http2-grpc";
import { note as m01_2 } from "./system-design/02-m01-2-dns-anycast-cdn";
import { note as m01_3 } from "./system-design/03-m01-3-l4-vs-l7-lb";
import { note as m01_4 } from "./system-design/04-m01-4-connection-lifecycle";
import { note as m02_1 } from "./system-design/05-m02-1-concurrency-models";

export const studyCategories: StudyCategory[] = [
    {
        id: "system-design",
        name: "System Design",
        description:
            "One-pager distillations from Senior → Staff backend and distributed systems drills.",
    },
];

export const studyNotes: StudyNote[] = [m01_1, m01_2, m01_3, m01_4, m02_1];

export function getNotesByCategory(categoryId: string): StudyNote[] {
    return studyNotes.filter((n) => n.category === categoryId);
}

export function getNote(categoryId: string, slug: string): StudyNote | undefined {
    return studyNotes.find((n) => n.category === categoryId && n.slug === slug);
}

export function getCategory(categoryId: string): StudyCategory | undefined {
    return studyCategories.find((c) => c.id === categoryId);
}
