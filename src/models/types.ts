import type { ObjectId } from "mongodb";

// ===== Documentos tal y como se guardan en MongoDB =====
// Las relaciones se guardan como listas de ObjectId (en AMBOS lados)

export type AlumnoModel = {
    _id?: ObjectId,
    nombre: string,
    edad: number,
    email: string,
    asignaturas: ObjectId[]
};

export type AsignaturaModel = {
    _id?: ObjectId,
    nombre: string,
    creditos: number,
    curso: number,
    alumnos: ObjectId[]
};

// ===== Inputs que llegan desde GraphQL (los IDs llegan como string) =====

export type AlumnoInput = {
    nombre: string,
    edad: number,
    email: string,
    asignaturas?: string[] | null
};

export type AlumnoUpdateInput = {
    nombre?: string | null,
    edad?: number | null,
    email?: string | null,
    asignaturas?: string[] | null
};

export type AsignaturaInput = {
    nombre: string,
    creditos: number,
    curso: number,
    alumnos?: string[] | null
};

export type AsignaturaUpdateInput = {
    nombre?: string | null,
    creditos?: number | null,
    curso?: number | null,
    alumnos?: string[] | null
};
