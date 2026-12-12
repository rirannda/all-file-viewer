package io.github.rirannda.milfile;

import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import java.util.*;

/** Bounded, single-pass source colouring. Spans never change the selectable text. */
final class Syntax {
    private static final int COMMENT=0xff526d73, STRING=0xff10683c, KEYWORD=0xff8134a3,
            NUMBER=0xffa1430a, NAME=0xff105eb3, SYMBOL=0xffaf2350;
    private static final String LANGS="json jsonl ndjson xml xsd yaml yml toml ini cfg conf properties env " +
            "sql css scss js jsx ts tsx mjs vue java kt kts go rs sh bash zsh py rb php c h cc cpp hpp cs swift dart " +
            "lua r pl bat ps1 gradle diff patch tex typ rst html htm xhtml svg md markdown mkd kml gpx";
    private static final Set<String> WORDS=new HashSet<>(Arrays.asList(("abstract and as async await begin bool boolean break by case catch char class " +
            "const continue data def default defer do double elif else elseif end enum except export extends false final finally float fn for from fun func " +
            "function go if implements import in include interface int internal is lambda let local long match mod module namespace new nil none not null " +
            "object of or override package pass private protected public pub raise record require return self short static string struct super suspend " +
            "switch then this throw throws trait true try type typeof undefined use using val var void when where while with yield echo print println " +
            "select distinct insert update delete table into values join group order on having limit create drop set primary key alter").split(" ")));
    static boolean supports(String ext) { return in(LANGS,ext); }
    private static boolean in(String list,String s) {
        return !s.isEmpty() && s.length()<=12 && (" "+list+" ").contains(" "+s+" ");
    }
    static CharSequence paint(String text,String ext) {
        if (!supports(ext) || text.length()>256*1024) return text;
        boolean xml=in("xml xsd html htm xhtml svg vue gpx kml",ext);
        boolean hash=in("py r rb sh bash zsh php ps1 pl yaml yml cfg ini conf properties toml env",ext);
        boolean dash=in("sql lua",ext), diff=in("diff patch",ext);
        boolean config=in("yaml yml cfg ini conf properties toml env",ext);
        boolean slash=!hash && !dash && !xml || ext.equals("php");
        int n=text.length(),count=0;
        SpannableStringBuilder result=new SpannableStringBuilder(text);
        for(int i=0;i<n && count<12000;) {
            int start=i, color=0;
            char c=text.charAt(i++);
            if (diff && (start==0 || text.charAt(start-1)=='\n')) {
                color=c=='+'?STRING:c=='-'?SYMBOL:c=='@'?NAME:0;
                while(i<n && text.charAt(i)!='\n')i++;
            } else if (xml && text.startsWith("<!--",start) || !xml && text.startsWith("/*",start)) {
                String end=xml?"-->":"*/";
                int p=text.indexOf(end,i+1);
                i=p<0?n:p+end.length();
                color=COMMENT;
            } else if ((hash && c=='#') || (dash && text.startsWith("--",start)) ||
                    (slash && text.startsWith("//",start)) || (c=='%' && ext.equals("tex")) ||
                    (c==';' && ext.equals("ini"))) {
                while(i<n && text.charAt(i)!='\n')i++;
                color=COMMENT;
            } else if(c=='"' || c=='\'' || c=='\u0060') {
                while(i<n) {
                    char a=text.charAt(i++);
                    if (a=='\\' && i<n) i++;
                    else if(a==c || (a=='\n' && c!='\u0060')) break;
                }
                int p=i;
                while(p<n && Character.isWhitespace(text.charAt(p)))p++;
                color=p<n && text.charAt(p)==':' ? NAME:STRING;
            } else if(Character.isDigit(c)) {
                while(i<n && (Character.isLetterOrDigit(text.charAt(i)) || "._".indexOf(text.charAt(i))>=0))i++;
                color=NUMBER;
            } else if(Character.isLetter(c) || c=='_' || c=='$' || c=='#' || c=='@' || (c=='\\' && ext.equals("tex"))) {
                while(i<n && (Character.isLetterOrDigit(text.charAt(i)) || text.charAt(i)=='_' || (config && text.charAt(i)=='-'))) i++;
                String token=text.substring(start,i);
                int p=i;
                while(p<n && text.charAt(p)==' ')p++;
                char next=p<n?text.charAt(p):0;
                if (c=='#' || c=='@' || c=='\\' || WORDS.contains(token.toLowerCase(Locale.ROOT))) color=KEYWORD;
                else if (c=='$' || next=='(' || next==':' || ((config || xml) && next=='=')) color=NAME;
                else if(xml && start>0 && "</".indexOf(text.charAt(start-1))>=0) color=SYMBOL;
            }
            if(color!=0) {
                result.setSpan(new ForegroundColorSpan(color),start,i,Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                count++;
            }
        }
        return result;
    }
}
