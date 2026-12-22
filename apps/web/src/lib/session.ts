import {create} from "zustand";export const useSession=create(()=>({status:"signedIn",locked:false,user:null,accessToken:"demo",accessTokenExpiresAt:Infinity}))
