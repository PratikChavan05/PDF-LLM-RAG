import os
import time
import shutil
from typing import Optional
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
import google.generativeai as genai
from google.api_core.exceptions import ResourceExhausted

from langchain_community.document_loaders import PyPDFLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import FAISS
from langchain_google_genai import GoogleGenerativeAIEmbeddings

# -----------------------
# FastAPI Setup
# -----------------------
app = FastAPI(title="PDF Q&A API", description="Upload PDFs and ask questions using Gemini + FAISS")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, replace with your frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -----------------------
# Load API Key
# -----------------------
load_dotenv()
API_KEY = os.getenv("GOOGLE_API_KEY")

if not API_KEY:
    raise ValueError("❌ GOOGLE_API_KEY not found in .env file")

genai.configure(api_key=API_KEY)

# -----------------------
# Global Variables
# -----------------------
vectorstore: Optional[FAISS] = None
retriever = None
model = genai.GenerativeModel("gemini-1.5-flash")
embeddings = GoogleGenerativeAIEmbeddings(model="models/embedding-001")

# -----------------------
# Pydantic Models
# -----------------------
class QuestionRequest(BaseModel):
    query: str

class QuestionResponse(BaseModel):
    answer: str
    context_used: Optional[str] = None

class UploadResponse(BaseModel):
    message: str
    filename: str
    chunks_created: int

# -----------------------
# Helper Functions
# -----------------------
def process_pdf(file_path: str) -> int:
    """Process PDF and create FAISS index"""
    global vectorstore, retriever
    
    try:
        # Load PDF
        loader = PyPDFLoader(file_path)
        documents = loader.load()
        
        # Split into chunks
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000, 
            chunk_overlap=200
        )
        docs = text_splitter.split_documents(documents)
        
        # Create FAISS index
        vectorstore = FAISS.from_documents(docs, embeddings)
        retriever = vectorstore.as_retriever(search_kwargs={"k": 6})
        
        # Save index
        faiss_index_path = "faiss_index"
        vectorstore.save_local(faiss_index_path)
        
        return len(docs)
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing PDF: {str(e)}")

def get_answer_with_retry(prompt: str, max_retries: int = 3) -> str:
    """Get answer from Gemini with retry logic"""
    for attempt in range(max_retries):
        try:
            response = model.generate_content(prompt)
            return response.text
        except ResourceExhausted:
            if attempt < max_retries - 1:
                wait_time = 10
                print(f"⚠️ Quota exceeded. Retrying in {wait_time} seconds...")
                time.sleep(wait_time)
            else:
                raise HTTPException(
                    status_code=429, 
                    detail="API quota exceeded. Please try again later."
                )
        except Exception as e:
            raise HTTPException(
                status_code=500, 
                detail=f"Error generating response: {str(e)}"
            )

# -----------------------
# API Endpoints
# -----------------------
@app.post("/upload_pdf/", response_model=UploadResponse)
async def upload_pdf(file: UploadFile = File(...)):
    """Upload and process PDF file"""
    
    # Validate file type
    if not file.filename.endswith('.pdf'):
        raise HTTPException(
            status_code=400, 
            detail="Only PDF files are allowed"
        )
    
    # Save uploaded file
    upload_dir = "uploads"
    os.makedirs(upload_dir, exist_ok=True)
    file_path = os.path.join(upload_dir, file.filename)
    
    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # Process PDF
        chunks_created = process_pdf(file_path)
        
        return UploadResponse(
            message=f"PDF uploaded and processed successfully!",
            filename=file.filename,
            chunks_created=chunks_created
        )
        
    except Exception as e:
        # Clean up file if processing failed
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=str(e))
    
    finally:
        # Clean up uploaded file after processing
        if os.path.exists(file_path):
            os.remove(file_path)

@app.post("/ask/", response_model=QuestionResponse)
async def ask_question(request: QuestionRequest):
    """Ask a question about the uploaded PDF"""
    
    if not retriever:
        raise HTTPException(
            status_code=400, 
            detail="No PDF has been uploaded yet. Please upload a PDF first."
        )
    
    if not request.query.strip():
        raise HTTPException(
            status_code=400, 
            detail="Question cannot be empty"
        )
    
    try:
        # Retrieve relevant context
        context_docs = retriever.invoke(request.query)
        context_text = "\n\n".join([doc.page_content for doc in context_docs])
        
        # Create prompt
        prompt = f"""You are an intelligent assistant with access to a document.
Answer the question based ONLY on the content provided below.
If the answer seems incomplete, continue and complete it from the context.
Provide clear, concise answers in simple language.
Structure your response with bullet points when appropriate don't use asterisks.
Also if required use computational tools to calculate the answer.

Context:
{context_text}

Question: {request.query}

Answer:"""
        
        # Get answer from Gemini
        answer = get_answer_with_retry(prompt)
        
        return QuestionResponse(
            answer=answer,
            context_used=context_text[:500] + "..." if len(context_text) > 500 else context_text
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health/")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy", 
        "pdf_processed": retriever is not None,
        "model": "gemini-1.5-flash"
    }

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "PDF Q&A API is running!",
        "docs": "/docs",
        "endpoints": {
            "upload": "/upload_pdf/",
            "ask": "/ask/",
            "health": "/health/"
        }
    }

# -----------------------
# Run the app
# -----------------------
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)