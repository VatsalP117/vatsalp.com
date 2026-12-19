export interface StudyNote {
    category: string;
    slug: string;
    session: string;
    moduleId: string;
    title: string;
    summary: string;
    date: string;
    level: string;
    nextReview?: string;
    nextUp?: string;
    content: string;
}

export interface StudyCategory {
    id: string;
    name: string;
    description: string;
}
