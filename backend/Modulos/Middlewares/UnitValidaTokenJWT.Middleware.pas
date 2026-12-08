unit UnitValidaTokenJWT.Middleware;

interface

uses
	Horse,
	Horse.JWT,
	System.SysUtils,
	System.StrUtils;

procedure MiddlewareDoc(Req: THorseRequest; Res: THorseResponse; Next: TNextProc);

implementation

procedure MiddlewareDoc(Req: THorseRequest; Res: THorseResponse; Next: TNextProc);
var
	path      : string;
	SECRET_KEY: string;
begin
	SECRET_KEY := GetEnvironmentVariable('SECRET_KEY');
	
	path := Req.RawWebRequest.PathInfo;
	if (not path.StartsWith('/swagger')) and (not path.StartsWith('/v1/login')) then
		HorseJWT(SECRET_KEY)(Req, Res, Next)
	else
		Next;
end;

end.
